/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@dar/contracts'],
  // The dev server refuses cross-origin dev resources, and a phone on the LAN or a
  // screenshot run reaches it as 127.0.0.1 rather than localhost.
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  // The kitchen screen is photographed and read from across the room; the dev
  // badge in the corner is noise on a wall display.
  devIndicators: false,
};

export default nextConfig;
