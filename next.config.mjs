const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ['pino', 'pino-pretty'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        // MinIO (dev)
        protocol: 'http',
        hostname: 'localhost',
        port: '9000',
        pathname: '/partsline/**',
      },
      {
        // DigitalOcean Spaces (prod)
        protocol: 'https',
        hostname: '**.digitaloceanspaces.com',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
