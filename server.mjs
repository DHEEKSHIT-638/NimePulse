import crypto from 'node:crypto';
import http from 'node:http';
import { parse } from 'node:url';
import next from 'next';

const dev = process.env.NODE_ENV === 'development';
if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

const hostname = process.env.HOST || undefined;
const port = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
const IP_FORMAT_RE = /^[0-9a-fA-F:.]{3,45}$/;

// Ephemeral per-process HMAC key used to authenticate the TCP peer IP injected below
// so external callers cannot spoof x-internal-client-ip directly.
const signingSecret =
  process.env.INTERNAL_IP_SIGNING_SECRET && process.env.INTERNAL_IP_SIGNING_SECRET.length >= 32
    ? process.env.INTERNAL_IP_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');
process.env.INTERNAL_IP_SIGNING_SECRET = signingSecret;

function normalizeRemoteAddress(rawAddress) {
  if (typeof rawAddress !== 'string') return null;
  const trimmed = rawAddress.trim().replace(/^::ffff:/i, '');
  if (!IP_FORMAT_RE.test(trimmed)) return null;
  return trimmed.slice(0, 64);
}

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      // Strip any client-supplied internal IP headers before stamping the verified socket peer.
      delete req.headers['x-internal-client-ip'];
      delete req.headers['x-internal-client-ip-sig'];

      const clientIp = normalizeRemoteAddress(req.socket?.remoteAddress);
      if (clientIp) {
        const sig = crypto.createHmac('sha256', signingSecret).update(clientIp).digest('hex');
        req.headers['x-internal-client-ip'] = clientIp;
        req.headers['x-internal-client-ip-sig'] = sig;
      }

      const parsedUrl = parse(req.url || '/', true);
      return handle(req, res, parsedUrl);
    });

    server.listen(port, hostname, () => {
      const bindHost = hostname || '0.0.0.0';
      console.log(`> Ready on http://${bindHost}:${port}`);
    });
  })
  .catch((err) => {
    console.error('[server.mjs] Failed to start Next.js server:', err);
    process.exit(1);
  });
