import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Settings & Vault Recovery',
  description:
    'Configure broadcast schedule timezone, title language, release alert channels, sync diagnostics, and cross-browser vault recovery.'
};

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
