import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ArchiTechIA',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'ArchiTechIA', statusBarStyle: 'black-translucent' },
};

export default function MLayout({ children }: { children: React.ReactNode }) {
  return <div style={{ background: '#0a0a18', minHeight: '100dvh' }}>{children}</div>;
}
