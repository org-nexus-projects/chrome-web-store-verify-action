import { createSign } from 'node:crypto';

export type ChromeWebStoreVerifierConfig = {
  publisherId: string;
  extensionId: string;
  expectedVersion: string;
  serviceAccountClientEmail: string;
  serviceAccountPrivateKey: string;
  pollAttempts?: number;
  pollIntervalMs?: number;
};

type TokenResponse = {
  access_token?: string;
};

type DistributionChannel = {
  crxVersion?: string;
};

type RevisionStatus = {
  distributionChannels?: DistributionChannel[];
};

type FetchStatusResponse = {
  publishedItemRevisionStatus?: RevisionStatus;
  submittedItemRevisionStatus?: RevisionStatus;
};

type FetchImplementation = typeof fetch;

const DEFAULT_POLL_ATTEMPTS = 30;
const DEFAULT_POLL_INTERVAL_MS = 5000;

export class ChromeWebStoreVerifier {
  private readonly publisherId: string;
  private readonly extensionId: string;
  private readonly expectedVersion: string;
  private readonly serviceAccountClientEmail: string;
  private readonly serviceAccountPrivateKey: string;
  private readonly pollAttempts: number;
  private readonly pollIntervalMs: number;
  private readonly fetchImplementation: FetchImplementation;

  constructor(
    config: ChromeWebStoreVerifierConfig,
    fetchImplementation: FetchImplementation = fetch
  ) {
    this.publisherId = config.publisherId;
    this.extensionId = config.extensionId;
    this.expectedVersion = config.expectedVersion;
    this.serviceAccountClientEmail = config.serviceAccountClientEmail;
    this.serviceAccountPrivateKey = config.serviceAccountPrivateKey;
    this.pollAttempts = config.pollAttempts ?? DEFAULT_POLL_ATTEMPTS;
    this.pollIntervalMs = config.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.fetchImplementation = fetchImplementation;
  }

  async verify(): Promise<string[]> {
    const accessToken = await this.getAccessToken();
    let lastReportedVersions: string[] = [];

    for (
      let attempt = 1;
      attempt <= this.pollAttempts;
      attempt += 1
    ) {
      const status = await this.fetchStatus(accessToken);
      lastReportedVersions = this.getReportedVersions(status);
      if (lastReportedVersions.includes(this.expectedVersion)) {
        return lastReportedVersions;
      }
      if (attempt < this.pollAttempts) {
        await this.sleep(this.pollIntervalMs);
      }
    }

    const reported = lastReportedVersions.join(', ') || 'none';
    throw new Error(
      `Chrome Web Store never reported version ${this.expectedVersion}; reported versions: ${reported}`
    );
  }

  private async getAccessToken(): Promise<string> {
    const assertion = this.createServiceAccountAssertion();
    const response = await this.fetchImplementation(
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion,
        }),
      }
    );
    const responseText = await response.text();
    if (!response.ok) {
      throw new Error(
        `Could not obtain Chrome Web Store access token (${response.status}): ${responseText}`
      );
    }

    const tokenResponse = JSON.parse(responseText) as TokenResponse;
    if (!tokenResponse.access_token) {
      throw new Error('Chrome Web Store token response had no access token');
    }
    return tokenResponse.access_token;
  }

  private createServiceAccountAssertion(): string {
    const now = Math.floor(Date.now() / 1000);
    const header = this.encodeJwtPart({ alg: 'RS256', typ: 'JWT' });
    const claims = this.encodeJwtPart({
      iss: this.serviceAccountClientEmail,
      scope: 'https://www.googleapis.com/auth/chromewebstore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    });
    const signer = createSign('RSA-SHA256');
    signer.update(`${header}.${claims}`);
    const signature = signer.sign(
      this.serviceAccountPrivateKey,
      'base64url'
    );
    return `${header}.${claims}.${signature}`;
  }

  private encodeJwtPart(value: unknown): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }

  private async fetchStatus(
    accessToken: string
  ): Promise<FetchStatusResponse> {
    const response = await this.fetchImplementation(
      `https://chromewebstore.googleapis.com/v2/publishers/${this.publisherId}/items/${this.extensionId}:fetchStatus`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    const responseText = await response.text();
    if (!response.ok) {
      throw new Error(
        `Chrome Web Store fetchStatus failed (${response.status}): ${responseText}`
      );
    }
    return JSON.parse(responseText) as FetchStatusResponse;
  }

  private getReportedVersions(status: FetchStatusResponse): string[] {
    const versions: string[] = [];
    const channels = [
      ...(status.publishedItemRevisionStatus?.distributionChannels ?? []),
      ...(status.submittedItemRevisionStatus?.distributionChannels ?? []),
    ];
    for (const channel of channels) {
      if (channel.crxVersion) {
        versions.push(channel.crxVersion);
      }
    }
    return versions;
  }

  private sleep(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }
}
