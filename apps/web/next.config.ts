import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@dochadzka/shared', '@dochadzka/ui'],
  // The student app (Expo web export in public/student, see scripts/build-student.mjs) is a
  // single-page app: every /student route that is not a file gets its index.html.
  async rewrites() {
    return [
      { source: '/student', destination: '/student/index.html' },
      { source: '/student/:path*', destination: '/student/index.html' },
    ];
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default withNextIntl(nextConfig);
