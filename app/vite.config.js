import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The build goes straight into the plugin: plugin/ui
export default defineConfig({
  plugins: [react()],
  base: './',
  build: { outDir: '../plugin/ui', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: { port: 5173, open: true },
});
