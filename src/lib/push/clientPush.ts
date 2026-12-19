'use client';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

export async function getPushSupportStatus(): Promise<{
  supported: boolean;
  serverEnabled: boolean;
  subscribed: boolean;
}> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return { supported: false, serverEnabled: false, subscribed: false };
  }

  try {
    const keyRes = await fetch('/api/push/public-key');
    const keyData = keyRes.ok ? await keyRes.json() : { enabled: false };
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    return {
      supported: true,
      serverEnabled: Boolean(keyData?.enabled && keyData?.publicKey),
      subscribed: Boolean(existing)
    };
  } catch {
    return { supported: true, serverEnabled: false, subscribed: false };
  }
}

export async function subscribeToBackgroundPush(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }

  try {
    const keyRes = await fetch('/api/push/public-key');
    if (!keyRes.ok) return false;
    const keyData = await keyRes.json();
    if (!keyData?.enabled || typeof keyData.publicKey !== 'string') return false;

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey)
      });
    }

    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: sub.toJSON() })
    });
    return saveRes.ok;
  } catch {
    return false;
  }
}
