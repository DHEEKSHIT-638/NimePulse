import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Settings & Preferences',
  description:
    'Configure broadcast schedule timezone, title language, release alert channels, and display preferences.',
  robots: {
    index: false,
    follow: true
  }
};

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
