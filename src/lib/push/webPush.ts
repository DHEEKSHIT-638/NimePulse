import crypto from 'crypto';

export interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  createdAt: string;
  userAgent?: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  tag?: string;
}

export interface PushSendResult {
  ok: boolean;
  status: number;
  gone: boolean;
  error?: string;
}

// Strict allowlist of official browser Web Push gateway domains (prevents SSRF via arbitrary endpoints).
const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
  '.googleapis.com',
  '.push.samsung.com',
  '.push.opera.com'
];

const ALLOWED_PUSH_EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com'
]);

function cleanEnv(val: string | undefined): string {
  if (!val) return '';
  return val.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

export function isAllowedPushEndpoint(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || /[\r\n]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true;
    return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  } catch {
    return false;
  }
}

export function isValidPushSubscription(input: unknown): input is {
  endpoint: string;
  keys: { p256dh: string; auth: string };
} {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const obj = input as Record<string, unknown>;
  if (!isAllowedPushEndpoint(obj.endpoint)) return false;
  if (!obj.keys || typeof obj.keys !== 'object' || Array.isArray(obj.keys)) return false;
  const keys = obj.keys as Record<string, unknown>;
  if (typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') return false;
  try {
    const p256dhBuf = Buffer.from(keys.p256dh, 'base64url');
    const authBuf = Buffer.from(keys.auth, 'base64url');
    // P-256 uncompressed public key is 65 bytes starting with 0x04; auth secret is 16 bytes
    return p256dhBuf.length === 65 && p256dhBuf[0] === 0x04 && authBuf.length === 16;
  } catch {
    return false;
  }
}

export function getVapidConfig(): {
  publicKey: string;
  privateKey: string;
  subject: string;
} | null {
  const publicKey = cleanEnv(process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
  const subject = cleanEnv(process.env.VAPID_SUBJECT) || 'mailto:admin@nimepulse.vercel.app';
  if (!publicKey || !privateKey) return null;
  try {
    const pub = Buffer.from(publicKey, 'base64url');
    const priv = Buffer.from(privateKey, 'base64url');
    if (pub.length !== 65 || pub[0] !== 0x04 || priv.length !== 32) return null;
    if (!/^mailto:|^https:\/\//i.test(subject)) return null;
    return { publicKey, privateKey, subject };
  } catch {
    return null;
  }
}

export function isWebPushConfigured(): boolean {
  return getVapidConfig() !== null;
}

/**
 * Generates a fresh P-256 VAPID keypair in URL-safe Base64 format compatible with browsers and RFC 8292.
 */
export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    publicKey: ecdh.getPublicKey().toString('base64url'),
    privateKey: ecdh.getPrivateKey().toString('base64url')
  };
}

function hmacSha256(key: Buffer, data: Buffer): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function hkdfExtractAndExpand(salt: Buffer, ikm: Buffer, info: Buffer, length: number): Buffer {
  const prk = hmacSha256(salt, ikm);
  const t = hmacSha256(prk, Buffer.concat([info, Buffer.from([1])]));
  return t.subarray(0, length);
}

/**
 * Encrypts a UTF-8 push payload per RFC 8291 (aes128gcm content encoding).
 */
export function encryptWebPushPayload(
  payloadText: string,
  uaPublicKeyB64: string,
  authSecretB64: string
): Buffer {
  const uaPublic = Buffer.from(uaPublicKeyB64, 'base64url');
  const authSecret = Buffer.from(authSecretB64, 'base64url');
  const plaintext = Buffer.from(payloadText, 'utf8');

  const localEcdh = crypto.createECDH('prime256v1');
  localEcdh.generateKeys();
  const asPublic = localEcdh.getPublicKey(); // 65 bytes uncompressed
  const ecdhSecret = localEcdh.computeSecret(uaPublic);
  const salt = crypto.randomBytes(16);

  // RFC 8291 Section 3.3: IKM = HKDF(salt=auth_secret, ikm=ecdh_secret, info="WebPush: info\0" || ua_public || as_public, 32)
  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\0', 'utf8'),
    uaPublic,
    asPublic
  ]);
  const ikm = hkdfExtractAndExpand(authSecret, ecdhSecret, keyInfo, 32);

  // RFC 8188 Section 2.2/2.3: CEK (16 bytes) and Nonce (12 bytes)
  const cek = hkdfExtractAndExpand(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16);
  const nonce = hkdfExtractAndExpand(salt, ikm, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12);

  // Single-record payload with trailing delimiter 0x02 (last record)
  const padded = Buffer.concat([plaintext, Buffer.from([2])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);

  // aes128gcm header: salt(16) || rs(4 uint32be) || idlen(1 uint8) || keyid(asPublic, 65 bytes)
  const header = Buffer.alloc(16 + 4 + 1 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  asPublic.copy(header, 21);

  return Buffer.concat([header, encrypted]);
}

function createVapidAuthorizationHeader(
  endpoint: string,
  vapid: { publicKey: string; privateKey: string; subject: string }
): string {
  const origin = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600; // 12h expiry

  const headerB64 = Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })).toString('base64url');
  const claimsB64 = Buffer.from(JSON.stringify({ aud: origin, exp, sub: vapid.subject })).toString('base64url');
  const signingInput = `${headerB64}.${claimsB64}`;

  const pubBuf = Buffer.from(vapid.publicKey, 'base64url');
  const privBuf = Buffer.from(vapid.privateKey, 'base64url');
  const x = pubBuf.subarray(1, 33).toString('base64url');
  const y = pubBuf.subarray(33, 65).toString('base64url');
  const d = privBuf.toString('base64url');

  const keyObject = crypto.createPrivateKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', x, y, d }
  });

  const sig = crypto.sign('sha256', Buffer.from(signingInput, 'utf8'), {
    key: keyObject,
    dsaEncoding: 'ieee-p1363'
  });

  const jwt = `${signingInput}.${sig.toString('base64url')}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

/**
 * Sends a single encrypted Web Push notification using RFC 8291 (aes128gcm) + RFC 8292 (VAPID ES256).
 */
export async function sendWebPushNotification(
  subscription: StoredPushSubscription,
  payload: PushPayload
): Promise<PushSendResult> {
  const vapid = getVapidConfig();
  if (!vapid) {
    return { ok: false, status: 503, gone: false, error: 'VAPID keys not configured' };
  }
  if (!isValidPushSubscription(subscription)) {
    return { ok: false, status: 400, gone: true, error: 'Invalid push subscription' };
  }

  try {
    const bodyText = JSON.stringify({
      title: String(payload.title || 'NimePulse').slice(0, 120),
      body: String(payload.body || '').slice(0, 300),
      url: typeof payload.url === 'string' && payload.url.startsWith('/') ? payload.url : '/schedule',
      icon: payload.icon,
      tag: payload.tag
    });

    const encrypted = encryptWebPushPayload(
      bodyText,
      subscription.keys.p256dh,
      subscription.keys.auth
    );
    const authorization = createVapidAuthorizationHeader(subscription.endpoint, vapid);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(subscription.endpoint, {
        method: 'POST',
        headers: {
          Authorization: authorization,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: '86400',
          Urgency: 'normal'
        },
        body: new Uint8Array(encrypted),
        signal: controller.signal
      });
      const gone = res.status === 404 || res.status === 410;
      return { ok: res.ok, status: res.status, gone };
    } finally {
      clearTimeout(timeout);
    }
  } catch (err: unknown) {
    return {
      ok: false,
      status: 0,
      gone: false,
      error: err instanceof Error ? err.message : 'Push delivery failed'
    };
  }
}
