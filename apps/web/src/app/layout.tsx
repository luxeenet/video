import type { Metadata } from 'next';
import './globals.css';
import { BRAND_NAME, BRAND_TAGLINE } from '@/lib/api';

export const metadata: Metadata = {
  title: {
    default: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
    template: `%s | ${BRAND_NAME}`,
  },
  description: BRAND_TAGLINE,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-[#fafafa] text-gray-900 antialiased">
        {children}
      </body>
    </html>
  );
}

