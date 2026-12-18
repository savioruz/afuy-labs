import { createServer } from 'node:http';
import { S3Client } from '@aws-sdk/client-s3';
import { createBroker, createS3Store } from './broker.mjs';

const usage = `Afuy update broker

Install in this directory with npm install, then start with npm start.
Required environment variables:
  UPDATE_BIND_HOST       Explicit interface to bind (e.g. 127.0.0.1 or LAN IP)
  UPDATE_BIND_PORT       TCP port 1-65535
  S3_ENDPOINT            RustFS/S3 HTTP(S) endpoint reachable by clients as well as this server
  S3_REGION              Signing region configured for the S3 service
  S3_BUCKET              Private release bucket
  S3_ACCESS_KEY_ID       Read-only service access key
  S3_SECRET_ACCESS_KEY   Read-only service secret key
  S3_MANIFEST_KEY        Object key of the release manifest
Optional:
  S3_SESSION_TOKEN       Session token for temporary S3 credentials
  PRESIGN_TTL_SECONDS    Signed URL lifetime in seconds, 60-3600 (default 900)

GET /{{target}}/{{arch}}/{{current_version}} returns Tauri dynamic update metadata.
Store this JSON as the private manifest; signature is the actual contents of the
Tauri-generated .sig file, never its URL:
  {"version":"1.2.3","notes":"Release notes","pub_date":"2026-01-01T00:00:00Z",
   "platforms":{"darwin-aarch64":{"key":"releases/afuy.tar.gz","signature":"<contents of .sig>"}}}
Use separate entries for linux, windows, darwin and x86_64, i686, aarch64, armv7.
This server does not authenticate callers: the deployment MUST enforce LAN/VPN
access controls for both the broker and RustFS. TLS is recommended on untrusted
networks. A signed URL is a temporary bearer credential; do not log or cache it.
Select a TTL long enough for clients to initiate/retry large downloads; S3 checks
the expiry at request time, so retries after expiry need a fresh metadata request.
Supply real infrastructure settings externally; keep credentials out of clients.
`;

if (process.argv.includes('--help')) {
  console.log(usage);
  process.exit(0);
}

function required(name) {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`Missing ${name}`);
  return value;
}

try {
  const host = required('UPDATE_BIND_HOST');
  const portText = required('UPDATE_BIND_PORT');
  const ttlText = process.env.PRESIGN_TTL_SECONDS ?? '900';
  if (!/^\d+$/.test(portText) || Number(portText) < 1 || Number(portText) > 65535) throw new Error('Invalid UPDATE_BIND_PORT');
  if (!/^\d+$/.test(ttlText) || Number(ttlText) < 60 || Number(ttlText) > 3600) throw new Error('Invalid PRESIGN_TTL_SECONDS');
  const endpoint = new URL(required('S3_ENDPOINT'));
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error('Invalid S3_ENDPOINT');
  const credentials = { accessKeyId: required('S3_ACCESS_KEY_ID'), secretAccessKey: required('S3_SECRET_ACCESS_KEY') };
  if (process.env.S3_SESSION_TOKEN) credentials.sessionToken = process.env.S3_SESSION_TOKEN;
  const client = new S3Client({ endpoint: endpoint.toString(), region: required('S3_REGION'), credentials, forcePathStyle: true, maxAttempts: 1 });
  const store = createS3Store({ client, bucket: required('S3_BUCKET'), manifestKey: required('S3_MANIFEST_KEY'), expiresIn: Number(ttlText) });
  const server = createServer(createBroker(store));
  server.on('error', () => { console.error('Update broker failed to listen'); process.exitCode = 1; client.destroy(); });
  server.listen(Number(portText), host, () => console.log('Update broker listening'));
} catch (error) {
  // Do not print SDK errors or configuration values: they may contain credentials.
  if (error instanceof Error && /^(Missing|Invalid) (UPDATE_BIND_HOST|UPDATE_BIND_PORT|PRESIGN_TTL_SECONDS|S3_ENDPOINT|S3_REGION|S3_BUCKET|S3_ACCESS_KEY_ID|S3_SECRET_ACCESS_KEY|S3_MANIFEST_KEY)$/.test(error.message)) console.error(error.message);
  else console.error('Invalid update broker configuration');
  process.exitCode = 1;
}
