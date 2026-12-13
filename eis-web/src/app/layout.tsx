// AX-EIS Next.js 루트 레이아웃 — 전사 공통 스크립트(ax-common.js, STD-UI-07)와 시맨틱 다크 테마를 로드한다.
import type { Metadata } from 'next';
import Script from 'next/script';
import './globals.css';

export const metadata: Metadata = {
  title: 'AX-EIS | Executive Information System',
  description: 'AX-EP 전사 경영정보시스템 (Next.js + React 19 + PostgreSQL axedp.eis)',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-screen antialiased">
        {children}
        <Script src="http://localhost:3010/ax-common.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
