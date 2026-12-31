# chrome-web-store-verify-action

Private composite GitHub Action that verifies the Chrome Web Store reports the expected extension version after a submission.

It authenticates with a Chrome Web Store service account, calls the Chrome Web Store API v2 `:fetchStatus` endpoint, and polls until the expected version appears in either the published or submitted revision.

## Usage

```yaml
- uses: org-nexus-projects/chrome-web-store-verify-action@v1
  with:
    publisher_id: ${{ secrets.CHROME_EXTENSION_PUBLISHER_ID }}
    extension_id: ${{ secrets.CHROME_EXTENSION_ID }}
    expected_version: ${{ steps.ext_version.outputs.version }}
    service_account_client_email: ${{ secrets.CHROME_EXTENSION_SERVICE_ACCOUNT_CLIENT_EMAIL }}
    service_account_private_key: ${{ secrets.CHROME_EXTENSION_SERVICE_ACCOUNT_PRIVATE_KEY }}
```

`poll_attempts` defaults to `30` and `poll_interval_ms` defaults to `5000`.

## Development

```sh
node --test test/*.test.ts
```
