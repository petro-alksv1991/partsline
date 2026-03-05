const nextConfig = {
  reactStrictMode: true,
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
