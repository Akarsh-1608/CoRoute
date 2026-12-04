/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['mongoose', 'bcryptjs', 'socket.io'],
  webpack: (config) => {
    // Prevent Windows OneDrive NTFS ReparsePoint readlink EINVAL errors
    config.resolve.symlinks = false;
    return config;
  },
};

export default nextConfig;
