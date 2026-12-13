// AX-EIS Next.js 설정 — standalone 경량 서빙(ADR-026 FE-2) 및 API 프록시를 구성한다.
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  async rewrites() {
    const apiBase = process.env.EIS_API_INTERNAL_URL ?? 'http://127.0.0.1:4100';
    return [
      {
        source: '/api/eis/:path*',
        destination: `${apiBase}/api/eis/:path*`,
      },
    ];
  },
};

export default nextConfig;
