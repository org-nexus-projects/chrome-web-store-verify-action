import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { ChromeWebStoreVerifier } from '../src/ChromeWebStoreVerifier.ts';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

function createVerifier(
  reportedVersions: string[],
  expectedVersion = '2.3.1'
): ChromeWebStoreVerifier {
  const fetchImplementation: typeof fetch = async (input) => {
    const url = String(input);
    if (url === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'fake-token' }), {
        status: 200,
      });
    }
    return new Response(
      JSON.stringify({
        publishedItemRevisionStatus: {
          distributionChannels: [{ crxVersion: '2.2.2' }],
        },
        submittedItemRevisionStatus: {
          distributionChannels: reportedVersions.map((version) => ({
            crxVersion: version,
          })),
        },
      }),
      { status: 200 }
    );
  };

  return new ChromeWebStoreVerifier(
    {
      publisherId: 'fake-publisher',
      extensionId: 'fake-extension',
      expectedVersion,
      serviceAccountClientEmail: 'fake@example.com',
      serviceAccountPrivateKey: privateKey,
      pollAttempts: 1,
      pollIntervalMs: 1,
    },
    fetchImplementation
  );
}

test('verify returns when the expected version is reported', async () => {
  const verifier = createVerifier(['2.3.1']);
  const versions = await verifier.verify();
  assert.ok(versions.includes('2.3.1'));
});

test('verify fails when the expected version is never reported', async () => {
  const verifier = createVerifier(['2.2.2']);
  await assert.rejects(
    verifier.verify(),
    /Chrome Web Store never reported version 2.3.1/
  );
});
