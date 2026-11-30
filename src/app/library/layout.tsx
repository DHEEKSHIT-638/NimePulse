import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'My Library',
  description:
    'Manage tracked anime, episode progress, personal scores, library sharing, and JSON backup import/export.'
};

export default function LibraryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
