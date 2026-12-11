import type { Metadata } from 'next';
import Link from 'next/link';
import { DEMO_BANNER_TEXT } from '@/lib/constants';
import './globals.css';

export const metadata: Metadata = {
  title: 'JanDrishti: Citizen Grievance & Corruption Reporting Platform',
  description:
    'Submit corruption and grievance complaints, protect your identity, and track progress with a secret key. Demo prototype using fictional data.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased flex min-h-screen flex-col bg-slate-50 text-slate-900">
        <div
          role="banner"
          className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs font-semibold text-amber-900"
        >
          {DEMO_BANNER_TEXT}
        </div>
        <div className="flex-1">{children}</div>
        <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
            <span>JanDrishti · Smart Citizen Grievance &amp; Accountability Prototype</span>
            <nav aria-label="Platform transparency links" className="flex flex-wrap gap-4 font-medium text-indigo-700">
              <Link href="/" className="hover:underline">
                Home
              </Link>
              <Link href="/privacy" className="hover:underline">
                Privacy &amp; Anonymity
              </Link>
              <Link href="/about/ai" className="hover:underline">
                AI Model Card
              </Link>
              <Link href="/about/ai-tools" className="hover:underline">
                AI Tools Disclosure
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
