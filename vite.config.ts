import { defineConfig } from 'vite';

// Relative base so the build also works when packaged for desktop (Electron/Tauri) and mobile (Capacitor).
export default defineConfig({
  base: './',
  server: { port: 5173, host: true },
  build: { chunkSizeWarningLimit: 2000 },
});
