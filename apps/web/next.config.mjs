/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@dar/contracts'],
  // The dev server refuses cross-origin dev resources, and a phone on the LAN or a
  // screenshot run reaches it as 127.0.0.1 rather than localhost.
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
};

export default nextConfig;
