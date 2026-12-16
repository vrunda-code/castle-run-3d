/** @type {import('next').NextConfig} */
/* GitHub Pages: `PAGES_BASE_PATH=/castle-run-3d npm run build` writes a static site to out/, served from that
   sub-path. Local dev and plain builds are unchanged (no base path, normal server). */
const base = process.env.PAGES_BASE_PATH || '';
const nextConfig = {
  reactStrictMode: true,
  ...(base ? { output: 'export', basePath: base, trailingSlash: true, images: { unoptimized: true } } : {}),
  env: { NEXT_PUBLIC_BASE_PATH: base },
};
export default nextConfig;
