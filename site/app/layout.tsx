import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Manrope } from 'next/font/google';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Polymatica',
  description: 'Local-first workspace for AI Research.',
};

export const viewport: Viewport = {
  maximumScale: 1,
};

const manrope = Manrope({ subsets: ['latin'] });

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`bg-white text-black ${manrope.className}`}
    >
      <body className="min-h-[100dvh] bg-gray-50">
        <div className="flex min-h-screen flex-col">
          <header className="border-b border-gray-200">
            <div className="mx-auto flex max-w-7xl items-center px-4 py-4 sm:px-6 lg:px-8">
              <Link href="/" className="flex items-center">
                <img
                  src="/icon.png"
                  alt=""
                  className="h-8 w-8 rounded-md"
                />
                <span className="ml-2 text-xl font-semibold text-gray-900">
                  Polymatica
                </span>
              </Link>
            </div>
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
