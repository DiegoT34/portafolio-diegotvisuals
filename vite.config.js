import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: 'assets',
  server: {
    port: 5173,
    host: true,
    allowedHosts: ['.trycloudflare.com'],
    open: '/',
  },
  preview: {
    port: 4173,
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 2048,
    cssMinify: true,
  },
});
