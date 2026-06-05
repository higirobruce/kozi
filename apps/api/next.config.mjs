/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@kozi/db', '@kozi/types'],
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client', 'pdfkit'],
  },
};

export default nextConfig;
