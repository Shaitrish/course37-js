import type { NextConfig } from 'next';
import { IMAGE_REMOTE_PATTERNS } from './lib/image-remote-patterns';

const nextConfig: NextConfig = {
  experimental: {
    // Deep imports instead of whole barrels, so each page ships only what it uses.
    optimizePackageImports: ['lucide-react'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 31536000,
    // Hosts your course images come from (Course37's CDN plus common ones). Add yours here.
    remotePatterns: IMAGE_REMOTE_PATTERNS,
  },
  poweredByHeader: false,
};

export default nextConfig;
