import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function readObject(input, name) {
    let value = input;
    if (typeof input === 'string') {
        try {
            value = JSON.parse(input);
        } catch {
            throw new Error(`${name} must be valid JSON`);
        }
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${name} must be a JSON object`);
    }
    return value;
}

function checkBase64url(value, name) {
    if (
        typeof value !== 'string' ||
        !value ||
        Buffer.from(value, 'base64url').toString('base64url') !== value
    ) {
        throw new Error(`${name} must be a nonempty Base64URL string`);
    }
}

function readAuthenticationOptions(input) {
    const payload = readObject(input, 'Authentication options');
    if (!('code' in payload)) return payload;
    if (payload.code !== 0) {
        throw new Error('Expected a successful authentication options response');
    }
    const data = readObject(payload.data, 'Authentication options data');
    return 'passkey' in data
        ? readObject(data.passkey, 'Authentication options data.passkey')
        : data;
}

export function signPasskey(passkeyJson, authenticationJson) {
    const { rpId, origin, credentialId, userHandle, keyPair } = readObject(
        passkeyJson,
        'Passkey package'
    );
    const options = readAuthenticationOptions(authenticationJson);
    const { challenge, allowCredentials, userVerification } = options;
    checkBase64url(credentialId, 'credentialId');
    checkBase64url(userHandle, 'userHandle');
    checkBase64url(challenge, 'challenge');

    if (typeof rpId !== 'string' || !rpId || typeof origin !== 'string') {
        throw new Error('Passkey package must include rpId and origin');
    }
    const url = new URL(origin);
    const localHttp = url.hostname === 'localhost' && url.protocol === 'http:';
    if (
        origin !== url.origin ||
        (url.protocol !== 'https:' && !localHttp) ||
        (url.hostname !== rpId && !url.hostname.endsWith(`.${rpId}`))
    ) {
        throw new Error('Passkey origin must match rpId or one of its subdomains');
    }
    if (options.rpId !== undefined && options.rpId !== rpId) {
        throw new Error('Authentication rpId does not match the passkey package');
    }
    if (options.origin !== undefined && options.origin !== origin) {
        throw new Error('Authentication origin does not match the passkey package');
    }
    if (userVerification === 'required') {
        throw new Error('Software signing cannot perform device verification');
    }
    if (allowCredentials != null && !Array.isArray(allowCredentials)) {
        throw new Error('allowCredentials must be an array');
    }
    if (
        allowCredentials?.length &&
        !allowCredentials.some(
            (entry) => entry?.type === 'public-key' && entry.id === credentialId
        )
    ) {
        throw new Error('This credential ID is absent from allowCredentials');
    }

    if (typeof keyPair?.privateKey !== 'string') {
        throw new Error('Passkey package is missing its PKCS#8 private key');
    }
    const privateKey = createPrivateKey({
        key: Buffer.from(keyPair.privateKey, 'base64'),
        format: 'der',
        type: 'pkcs8',
    });
    if (
        privateKey.asymmetricKeyType !== 'ec' ||
        privateKey.asymmetricKeyDetails.namedCurve !== 'prime256v1'
    ) {
        throw new Error('Expected an ES256 (P-256) private key');
    }
    const publicKey = createPublicKey(privateKey)
        .export({ format: 'der', type: 'spki' })
        .toString('base64');
    if (publicKey !== keyPair.publicKey) {
        throw new Error('Private and public keys in the passkey package differ');
    }

    const clientDataJSON = Buffer.from(
        JSON.stringify({
            type: 'webauthn.get',
            challenge,
            origin,
            crossOrigin: false,
        })
    );
    const authenticatorData = Buffer.concat([
        createHash('sha256').update(rpId).digest(),
        Buffer.from([0x01]), // UP only, matching the software credential.
        Buffer.alloc(4), // This credential uses a constant zero counter.
    ]);
    const clientDataHash = createHash('sha256').update(clientDataJSON).digest();
    const signature = sign(
        'sha256',
        Buffer.concat([authenticatorData, clientDataHash]),
        { key: privateKey, dsaEncoding: 'der' }
    );

    return {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        authenticatorAttachment: 'platform',
        clientExtensionResults: {},
        response: {
            authenticatorData: authenticatorData.toString('base64url'),
            clientDataJSON: clientDataJSON.toString('base64url'),
            signature: signature.toString('base64url'),
            userHandle,
        },
    };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [passkeyPath, optionsPath] = process.argv.slice(2);
    const usage =
        'Usage: node sign-passkey.mjs passkey.json auth-options.json > assertion.json';
    if (passkeyPath === '--help') {
        process.stdout.write(`${usage}\n`);
    } else if (!passkeyPath || !optionsPath) {
        process.stderr.write(`${usage}\n`);
        process.exitCode = 1;
    } else {
        try {
            const assertion = signPasskey(
                readFileSync(passkeyPath, 'utf8'),
                readFileSync(optionsPath === '-' ? 0 : optionsPath, 'utf8')
            );
            process.stdout.write(`${JSON.stringify(assertion, null, 2)}\n`);
        } catch (error) {
            process.stderr.write(`Passkey signing failed: ${error.message}\n`);
            process.exitCode = 1;
        }
    }
}
