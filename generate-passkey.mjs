import {
    createHash,
    generateKeyPairSync,
    randomBytes,
    sign,
} from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ES256 = -7;
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function decodeBase64url(value, field) {
    if (typeof value !== 'string' || !value) {
        throw new Error(`${field} must be a nonempty Base64URL string`);
    }
    const decoded = Buffer.from(value, 'base64url');
    if (decoded.toString('base64url') !== value) {
        throw new Error(`${field} must be a nonempty Base64URL string`);
    }
    return decoded;
}

function resolveOrigin(value, rpId) {
    if (typeof value !== 'string') throw new Error('origin must be a string');

    const url = new URL(value.trim() || `https://${rpId}`);
    const localHttp = url.hostname === 'localhost' && url.protocol === 'http:';
    if (
        (url.protocol !== 'https:' && !localHttp) ||
        url.username ||
        url.password ||
        url.pathname !== '/' ||
        url.search ||
        url.hash
    ) {
        throw new Error('origin must be an HTTPS origin or http://localhost');
    }
    if (url.hostname !== rpId && !url.hostname.endsWith(`.${rpId}`)) {
        throw new Error('origin must use rp.id or one of its subdomains');
    }
    return url.origin;
}

export function parseRegistrationOptions(jsonData, defaultOrigin = '') {
    let input = jsonData;
    if (typeof input === 'string') {
        try {
            input = JSON.parse(input);
        } catch {
            throw new Error('Input must be valid JSON');
        }
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new Error('Input must be a WebAuthn registration options object');
    }

    const wrapped = 'code' in input;
    if (wrapped && (input.code !== 0 || !input.data)) {
        throw new Error('Expected a successful response with code: 0 and data');
    }
    const options = wrapped ? input.data : input;
    const { rp, user, challenge, pubKeyCredParams, authenticatorSelection } =
        options;
    const rpId = rp?.id;
    if (
        typeof rpId !== 'string' ||
        rpId.length > 253 ||
        !rpId.split('.').every((label) => DOMAIN_LABEL.test(label))
    ) {
        throw new Error('rp.id must be a lowercase hostname');
    }
    decodeBase64url(challenge, 'challenge');
    const userHandle = user?.id;
    if (decodeBase64url(userHandle, 'user.id').length > 64) {
        throw new Error('user.id must be at most 64 bytes');
    }
    if (typeof user.name !== 'string' || !user.name.trim()) {
        throw new Error('user.name is required');
    }
    if (
        !Array.isArray(pubKeyCredParams) ||
        !pubKeyCredParams.some(
            (param) => param?.type === 'public-key' && param.alg === ES256
        )
    ) {
        throw new Error('pubKeyCredParams must allow ES256 (-7)');
    }
    if (authenticatorSelection?.userVerification === 'required') {
        throw new Error(
            'Software generation cannot perform device verification'
        );
    }

    return {
        rpId,
        challenge,
        userHandle,
        username: user.name,
        origin: resolveOrigin(input.origin ?? defaultOrigin, rpId),
        excludeCredentials: options.excludeCredentials,
    };
}

function encodeCosePublicKey({ x, y }) {
    return Buffer.concat([
        Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01]), // EC2, ES256, P-256
        Buffer.from([0x21, 0x58, 32]),
        Buffer.from(x, 'base64url'),
        Buffer.from([0x22, 0x58, 32]),
        Buffer.from(y, 'base64url'),
    ]);
}

function encodeAttestation(authData, signature) {
    const fmt = signature ? 'packed' : 'none';
    const statement = signature
        ? Buffer.concat([
              Buffer.from([0xa2, 0x63]),
              Buffer.from('alg'),
              Buffer.from([0x26, 0x63]), // COSE algorithm -7 (ES256).
              Buffer.from('sig'),
              Buffer.from([0x58, signature.length]),
              signature,
          ])
        : Buffer.from([0xa0]);
    return Buffer.concat([
        Buffer.from([0xa3, 0x63]),
        Buffer.from('fmt'),
        Buffer.from([0x60 + fmt.length]),
        Buffer.from(fmt),
        Buffer.from([0x67]),
        Buffer.from('attStmt'),
        statement,
        Buffer.from([0x68]),
        Buffer.from('authData'),
        Buffer.from([0x58, authData.length]), // Fixed P-256 data fits one length byte.
        authData,
    ]);
}

export function buildRegistrationCredential(
    { rpId, challenge, origin },
    credentialIdBytes,
    publicKey,
    privateKey
) {
    const credentialId = credentialIdBytes.toString('base64url');
    const credentialIdLength = Buffer.alloc(2);
    credentialIdLength.writeUInt16BE(credentialIdBytes.length);

    const authData = Buffer.concat([
        createHash('sha256').update(rpId).digest(),
        Buffer.from([0x41]), // UP and AT. No device verification or backup flags.
        Buffer.alloc(4), // Signature counter.
        Buffer.alloc(16), // AAGUID for this software credential.
        credentialIdLength,
        credentialIdBytes,
        encodeCosePublicKey(publicKey.export({ format: 'jwk' })),
    ]);
    const clientData = {
        type: 'webauthn.create',
        challenge,
        origin,
        crossOrigin: false,
    };
    const clientDataJSON = Buffer.from(JSON.stringify(clientData));
    const signature = privateKey
        ? sign(
              'sha256',
              Buffer.concat([
                  authData,
                  createHash('sha256').update(clientDataJSON).digest(),
              ]),
              { key: privateKey, dsaEncoding: 'der' }
          )
        : undefined;

    return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        authenticatorAttachment: 'platform',
        clientExtensionResults: {},
        response: {
            attestationObject: encodeAttestation(authData, signature).toString(
                'base64url'
            ),
            clientDataJSON: clientDataJSON.toString('base64url'),
            authenticatorData: authData.toString('base64url'),
            publicKey: publicKey
                .export({ format: 'der', type: 'spki' })
                .toString('base64'),
            publicKeyAlgorithm: ES256,
            transports: ['internal'],
        },
    };
}

export function generatePasskey(jsonData) {
    const input = parseRegistrationOptions(jsonData);
    const { rpId, challenge, userHandle, username, origin } = input;
    const { publicKey, privateKey } = generateKeyPairSync('ec', {
        namedCurve: 'prime256v1',
    });
    const attestation = buildRegistrationCredential(
        input,
        randomBytes(20),
        publicKey
    );
    const credentialId = attestation.id;
    const keyPair = {
        publicKey: attestation.response.publicKey,
        privateKey: privateKey
            .export({ format: 'der', type: 'pkcs8' })
            .toString('base64'),
    };

    return {
        rpId,
        origin,
        userHandle,
        credentialId,
        keyPair,
        result: {
            0: {
                username,
                credentials: {
                    passkeyId: credentialId,
                    challenge,
                    attestation: JSON.stringify(attestation),
                },
            },
        },
    };
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    const [inputPath, ...extraArgs] = process.argv.slice(2);
    const usage =
        'Usage: node generate-passkey.mjs [registration-options.json] > passkey.json';
    if (inputPath === '--help') {
        process.stdout.write(`${usage}\n`);
    } else if (extraArgs.length || (!inputPath && process.stdin.isTTY)) {
        process.stderr.write(`${usage}\n`);
        process.exitCode = 1;
    } else {
        try {
            const source = inputPath && inputPath !== '-' ? inputPath : 0;
            const result = generatePasskey(readFileSync(source, 'utf8'));
            process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        } catch (error) {
            process.stderr.write(
                `Passkey generation failed: ${error.message}\n`
            );
            process.exitCode = 1;
        }
    }
}
