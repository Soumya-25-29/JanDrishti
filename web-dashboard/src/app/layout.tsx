import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'JanDrishti — Government Public Works & Transparency Dashboard',
  description:
    'Monitor public infrastructure budgets, project progress, automated red flags, and citizen fraud complaints in real time.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
