const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['pino', 'pino-pretty'],
  experimental: {
    serverActions: {
      bodySizeLimit: '15mb',
    },
    proxyClientMaxBodySize: '15mb',
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    dangerouslyAllowLocalIP: process.env.NODE_ENV === 'development',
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
  // Редирект 301 після перейменування slug direction1 → direction (T2 P5).
  // Зберігає вже проіндексовані посилання /category/direction1.
  async redirects() {
    return [
      {
        source: '/category/direction1',
        destination: '/category/direction',
        statusCode: 301,
      },
      // Перейменування slug antivols-de-roue → boulons-de-roue : продукти sont
      // des boulons de roue ordinaires (FEBI 18913/26744), pas des antivols.
      {
        source: '/category/antivols-de-roue',
        destination: '/category/boulons-de-roue',
        statusCode: 301,
      },
    ];
  },
};

export default nextConfig;
