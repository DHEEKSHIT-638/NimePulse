import { UserSettings, UserTrackingRecord } from '../types/library';
import { AppNotification } from '../types/schedule';
import { StoredPushSubscription } from '../push/webPush';

export interface UserAccountRecord {
  userId: string;
  username: string;
  usernameLower: string;
  passwordHash: string;
  shareId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CloudUserBundle {
  userId: string;
  library: Record<string, UserTrackingRecord>;
  settings?: UserSettings;
  notifications?: AppNotification[];
  searchHistory?: string[];
  pushSubscriptions?: StoredPushSubscription[];
  shareId?: string;
  vaultKey?: string;
  updatedAt: string;
}

function cleanEnvVal(val: string | undefined): string {
  if (!val) return '';
  return val.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function getKvConfig(): { url: string; token: string } | null {
  if (process.env.NODE_ENV === 'test') return null;
  const url = cleanEnvVal(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL);
  const token = cleanEnvVal(process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN);
  if (!url || !token || !/^https:\/\//i.test(url)) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

export function isCloudKvEnabled(): boolean {
  return getKvConfig() !== null;
}

export function getStorageMode(): 'cloud-kv' | 'serverless-tmp' | 'local-disk' {
  if (isCloudKvEnabled()) return 'cloud-kv';
  if (process.env.VERCEL === '1') return 'serverless-tmp';
  return 'local-disk';
}

async function kvCommand<T = unknown>(args: (string | number)[]): Promise<T | null> {
  const cfg = getKvConfig();
  if (!cfg) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args),
      signal: controller.signal
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: T; error?: string };
    return json.result ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function kvGetJson<T>(key: string): Promise<T | null> {
  const raw = await kvCommand<string>(['GET', key]);
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function kvSetJson(key: string, value: unknown): Promise<boolean> {
  const res = await kvCommand<string>(['SET', key, JSON.stringify(value)]);
  return res === 'OK';
}

export async function kvDelete(key: string): Promise<void> {
  await kvCommand(['DEL', key]);
}
