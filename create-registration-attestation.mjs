import { createPrivateKey, createPublicKey } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
    buildRegistrationCredential,
    decodeBase64url,
    parseRegistrationOptions,
} from './generate-passkey.mjs';

export function createRegistrationAttestation(jsonData, passkey) {
    if (typeof passkey?.keyPair?.privateKey !== 'string') {
        throw new Error('Passkey package is missing its PKCS#8 private key');
    }
    const input = parseRegistrationOptions(jsonData, passkey.origin);
    if (
        input.rpId !== passkey.rpId ||
        input.origin !== passkey.origin ||
        input.userHandle !== passkey.userHandle
    ) {
        throw new Error(
            'Registration options do not match the passkey package'
        );
    }
    const credentialId = decodeBase64url(passkey.credentialId, 'credentialId');
    if (credentialId.length !== 20) {
        throw new Error('Expected a credential ID from generate-passkey.mjs');
    }
    if (
        input.excludeCredentials?.some(
            (entry) =>
                entry?.type === 'public-key' &&
                entry.id === passkey.credentialId
        )
    ) {
        throw new Error('The credential is already in excludeCredentials');
    }

    const privateKey = createPrivateKey({
        key: Buffer.from(passkey.keyPair.privateKey, 'base64'),
        format: 'der',
        type: 'pkcs8',
    });
    if (
        privateKey.asymmetricKeyType !== 'ec' ||
        privateKey.asymmetricKeyDetails.namedCurve !== 'prime256v1'
    ) {
        throw new Error('Expected an ES256 (P-256) private key');
    }
    const publicKey = createPublicKey(privateKey);
    if (
        publicKey.export({ format: 'der', type: 'spki' }).toString('base64') !==
        passkey.keyPair.publicKey
    ) {
        throw new Error(
            'Private and public keys in the passkey package differ'
        );
    }

    return buildRegistrationCredential(
        input,
        credentialId,
        publicKey,
        privateKey
    );
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    const [inputPath, passkeyPath, ...extraArgs] = process.argv.slice(2);
    const usage =
        'Usage: node create-registration-attestation.mjs registration-options.json passkey.json > attestation.json';
    if (inputPath === '--help') {
        process.stdout.write(`${usage}\n`);
    } else if (!inputPath || !passkeyPath || extraArgs.length) {
        process.stderr.write(`${usage}\n`);
        process.exitCode = 1;
    } else {
        try {
            const attestation = createRegistrationAttestation(
                readFileSync(inputPath === '-' ? 0 : inputPath, 'utf8'),
                JSON.parse(readFileSync(passkeyPath, 'utf8'))
            );
            process.stdout.write(`${JSON.stringify(attestation, null, 2)}\n`);
        } catch (error) {
            process.stderr.write(
                `Registration attestation failed: ${error.message}\n`
            );
            process.exitCode = 1;
        }
    }
}
