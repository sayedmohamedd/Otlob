/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@dar/contracts', '@dar/api'],
  // The API runs in-process behind the /v1 route handlers. Prisma ships a native
  // engine, so it stays a runtime dependency instead of being bundled.
  serverExternalPackages: [
    '@nestjs/common',
    '@nestjs/core',
    '@nestjs/platform-fastify',
    'fastify',
    'reflect-metadata',
    '@prisma/client',
    '.prisma/client',
    '@prisma/engines',
  ],
  // Prisma loads its query engine and runtime through computed paths, so the
  // tracer cannot see them. Both live in the pnpm store at the repo root.
  outputFileTracingIncludes: {
    '/v1/[[...path]]': [
      '../../apps/api/package.json',
      '../../node_modules/.pnpm/**/@prisma/client/runtime/**/*',
      '../../node_modules/.pnpm/**/node_modules/@prisma/client/runtime/**/*',
    ],
  },
  // The dev server refuses cross-origin dev resources, and a phone on the LAN or a
  // screenshot run reaches it as 127.0.0.1 rather than localhost.
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  // The kitchen screen is photographed and read from across the room; the dev
  // badge in the corner is noise on a wall display.
  devIndicators: false,
};

export default nextConfig;
