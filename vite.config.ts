import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so a build runs from any folder: client domain, VISENSE hosting or a kiosk PC.
export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __EPV_DEFAULT_PROJECT__: JSON.stringify(process.env.PROJECT || 'demo'),
    __EPV_VERSION__: JSON.stringify(process.env.npm_package_version || '0.0.0'),
  },
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 800 },
});
