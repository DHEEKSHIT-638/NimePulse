import crypto from 'crypto';
import { describe, it, expect, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  encryptWebPushPayload,
  generateVapidKeys,
  isAllowedPushEndpoint,
  isValidPushSubscription
} from '@/lib/push/webPush';
import { GET as cronGet } from '@/app/api/cron/sync/route';

function hkdf(salt: Buffer, ikm: Buffer, info: Buffer, len: number): Buffer {
  const prk = crypto.createHmac('sha256', salt).update(ikm).digest();
  return crypto.createHmac('sha256', prk).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, len);
}

describe('Zero-Dependency Web Push (RFC 8291/8292) & Cron Auth', () => {
  const originalCronSecret = process.env.CRON_SECRET;

  afterEach(() => {
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
  });

  it('encrypts and round-trip decrypts RFC 8291 aes128gcm payloads accurately', () => {
    const ua = crypto.createECDH('prime256v1');
    ua.generateKeys();
    const uaPubB64 = ua.getPublicKey().toString('base64url');
    const authSecret = crypto.randomBytes(16);
    const authB64 = authSecret.toString('base64url');

    const payload = JSON.stringify({ title: 'Finished Airing', body: 'All 12 episodes aired!', url: '/library?tab=FULLY_AIRED' });
    const packet = encryptWebPushPayload(payload, uaPubB64, authB64);

    // Parse RFC 8188 header: salt(16) || rs(4) || idlen(1) || asPublic(65)
    const salt = packet.subarray(0, 16);
    const rs = packet.readUInt32BE(16);
    const idLen = packet.readUInt8(20);
    const asPublic = packet.subarray(21, 21 + idLen);
    const cipherAndTag = packet.subarray(21 + idLen);
    const ciphertext = cipherAndTag.subarray(0, cipherAndTag.length - 16);
    const tag = cipherAndTag.subarray(cipherAndTag.length - 16);

    expect(rs).toBe(4096);
    expect(idLen).toBe(65);

    const shared = ua.computeSecret(asPublic);
    const ikm = hkdf(
      authSecret,
      shared,
      Buffer.concat([Buffer.from('WebPush: info\0', 'utf8'), ua.getPublicKey(), asPublic]),
      32
    );
    const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16);
    const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12);

    const decipher = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

    // Last byte must be 0x02 record delimiter
    expect(decrypted[decrypted.length - 1]).toBe(2);
    expect(decrypted.subarray(0, -1).toString('utf8')).toBe(payload);
  });

  it('generates valid P-256 VAPID keypairs', () => {
    const keys = generateVapidKeys();
    const pub = Buffer.from(keys.publicKey, 'base64url');
    const priv = Buffer.from(keys.privateKey, 'base64url');
    expect(pub.length).toBe(65);
    expect(pub[0]).toBe(0x04);
    expect(priv.length).toBe(32);
  });

  it('blocks SSRF / non-push endpoints and accepts official browser push gateways', () => {
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc123')).toBe(true);
    expect(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
    expect(isAllowedPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    expect(isAllowedPushEndpoint('https://wns2-bl2p.notify.windows.com/w/?token=abc')).toBe(true);

    // SSRF & malformed rejections
    expect(isAllowedPushEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false);
    expect(isAllowedPushEndpoint('https://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isAllowedPushEndpoint('https://127.0.0.1:8080/admin')).toBe(false);
    expect(isAllowedPushEndpoint('https://evil.com/fcm.googleapis.com')).toBe(false);
    expect(isAllowedPushEndpoint('https://user:pass@fcm.googleapis.com/send')).toBe(false);
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com:8443/send')).toBe(false);

    const ua = crypto.createECDH('prime256v1');
    ua.generateKeys();
    expect(
      isValidPushSubscription({
        endpoint: 'https://fcm.googleapis.com/fcm/send/valid',
        keys: {
          p256dh: ua.getPublicKey().toString('base64url'),
          auth: crypto.randomBytes(16).toString('base64url')
        }
      })
    ).toBe(true);
    expect(
      isValidPushSubscription({
        endpoint: 'https://evil.example.com/hook',
        keys: {
          p256dh: ua.getPublicKey().toString('base64url'),
          auth: crypto.randomBytes(16).toString('base64url')
        }
      })
    ).toBe(false);
  });

  it('fails closed on /api/cron/sync when CRON_SECRET is missing or mismatched', async () => {
    delete process.env.CRON_SECRET;
    const reqMissing = new NextRequest('http://localhost:3000/api/cron/sync');
    const resMissing = await cronGet(reqMissing);
    expect(resMissing.status).toBe(503);

    process.env.CRON_SECRET = 'super-secret-cron-token-12345';
    const reqWrong = new NextRequest('http://localhost:3000/api/cron/sync', {
      headers: { Authorization: 'Bearer wrong-token' }
    });
    const resWrong = await cronGet(reqWrong);
    expect(resWrong.status).toBe(401);
  });
});
