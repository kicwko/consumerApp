import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

/**
 * Parses raw JSON or base64-encoded JSON for a Google Service Account key.
 * @param {string} rawInput
 * @returns {{ client_email: string, private_key: string, token_uri?: string }}
 */
export function parseServiceAccountJson(rawInput) {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    throw new Error('GDRIVE_SERVICE_ACCOUNT_JSON is empty.');
  }

  let parsed;
  try {
    const jsonText = trimmed.startsWith('{')
      ? trimmed
      : Buffer.from(trimmed, 'base64').toString('utf8');
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(
      `Invalid GDRIVE_SERVICE_ACCOUNT_JSON: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (!parsed?.client_email || !parsed?.private_key) {
    throw new Error(
      'Service account JSON must contain client_email and private_key.',
    );
  }

  return parsed;
}

function encodeBase64Url(value) {
  return Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Builds a signed RS256 JWT assertion for Google OAuth2 service account exchange.
 */
export function createServiceAccountJwt(
  serviceAccount,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  const tokenUri = serviceAccount.token_uri || TOKEN_URL;
  const header = encodeBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = encodeBase64Url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: DRIVE_SCOPE,
      aud: tokenUri,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer
    .sign(serviceAccount.private_key, 'base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  return `${signingInput}.${signature}`;
}

/**
 * Exchanges a service-account JWT for an OAuth2 access token.
 */
export async function fetchAccessToken(
  serviceAccount,
  fetchImpl = globalThis.fetch,
) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('Global fetch is required (Node.js 18+).');
  }

  const tokenUri = serviceAccount.token_uri || TOKEN_URL;
  const assertion = createServiceAccountJwt(serviceAccount);
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const response = await fetchImpl(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(
      `Google OAuth token exchange failed (${response.status}): ${responseText}`,
    );
  }

  const data = JSON.parse(responseText);
  if (!data?.access_token) {
    throw new Error('Google OAuth response did not include access_token.');
  }

  return data.access_token;
}

/**
 * Overwrites an existing private Google Drive file in-place so its file ID
 * and sharing URL stay identical on every build.
 */
export async function uploadDriveFileInPlace({
  fileId,
  filePath,
  mimeType = 'application/octet-stream',
  serviceAccountJson,
  fetchImpl = globalThis.fetch,
  readFileSyncImpl = fs.readFileSync,
}) {
  const cleanFileId = (fileId || '').trim();
  const cleanFilePath = (filePath || '').trim();
  if (!cleanFileId) {
    throw new Error('DRIVE_FILE_ID is required to overwrite in-place.');
  }
  if (!cleanFilePath) {
    throw new Error('FILE_PATH is required.');
  }

  const serviceAccount = parseServiceAccountJson(serviceAccountJson);
  const fileBuffer = readFileSyncImpl(cleanFilePath);
  const accessToken = await fetchAccessToken(serviceAccount, fetchImpl);

  const uploadUrl = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
    cleanFileId,
  )}?uploadType=media&supportsAllDrives=true`;

  const response = await fetchImpl(uploadUrl, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': mimeType,
      'Content-Length': String(fileBuffer.byteLength),
    },
    body: fileBuffer,
  });

  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(
      `Google Drive in-place upload failed (${response.status}): ${responseText}`,
    );
  }

  let result = {};
  try {
    result = responseText ? JSON.parse(responseText) : {};
  } catch {
    result = { id: cleanFileId };
  }

  const resolvedId = result.id || cleanFileId;
  return {
    id: resolvedId,
    name: result.name,
    viewUrl: `https://drive.google.com/file/d/${resolvedId}/view`,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${resolvedId}`,
  };
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--file-id') {
      args.fileId = argv[++i];
    } else if (token === '--file-path') {
      args.filePath = argv[++i];
    } else if (token === '--mime-type') {
      args.mimeType = argv[++i];
    }
  }
  return args;
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  const result = await uploadDriveFileInPlace({
    fileId: cli.fileId || process.env.DRIVE_FILE_ID,
    filePath: cli.filePath || process.env.FILE_PATH,
    mimeType:
      cli.mimeType || process.env.MIME_TYPE || 'application/octet-stream',
    serviceAccountJson: process.env.GDRIVE_SERVICE_ACCOUNT_JSON,
  });

  console.log(`Updated private Drive file in-place: ${result.viewUrl}`);
}

const isMainModule =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  main().catch(err => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
