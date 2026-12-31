import { ChromeWebStoreVerifier } from './ChromeWebStoreVerifier.ts';

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function getPositiveIntegerEnv(name: string, fallback: number): number {
  const rawValue = process.env[name];
  if (!rawValue) {
    return fallback;
  }
  const parsedValue = Number.parseInt(rawValue, 10);
  if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer`);
  }
  return parsedValue;
}

function writeLine(message: string): void {
  process.stdout.write(`${message}\n`);
}

async function main(): Promise<void> {
  const verifier = new ChromeWebStoreVerifier({
    publisherId: getRequiredEnv('CHROME_PUBLISHER_ID'),
    extensionId: getRequiredEnv('CHROME_EXTENSION_ID'),
    expectedVersion: getRequiredEnv('EXPECTED_VERSION'),
    serviceAccountClientEmail: getRequiredEnv(
      'CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL'
    ),
    serviceAccountPrivateKey: getRequiredEnv(
      'CHROME_SERVICE_ACCOUNT_PRIVATE_KEY'
    ).replaceAll('\\n', '\n'),
    pollAttempts: getPositiveIntegerEnv('POLL_ATTEMPTS', 30),
    pollIntervalMs: getPositiveIntegerEnv('POLL_INTERVAL_MS', 5000),
  });

  const reportedVersions = await verifier.verify();
  writeLine(
    `Chrome Web Store reports version ${process.env.EXPECTED_VERSION} (${reportedVersions.join(', ')})`
  );
}

try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`::error::${message}\n`);
  process.exitCode = 1;
}
