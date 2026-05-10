/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@sme/db', '@sme/types'],
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client', 'pdfkit'],
  },
};

export default nextConfig;
