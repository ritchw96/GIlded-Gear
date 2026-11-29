import { defineConfig } from 'vite';

// Relative base so the build also works when packaged for desktop (Electron/Tauri) and mobile (Capacitor).
export default defineConfig({
  base: './',
  server: { port: 5173, host: true },
  build: {
    // Phaser on its own is ~1.2 MB minified; that's expected.
    chunkSizeWarningLimit: 1400,
    rolldownOptions: {
      output: {
        // The engines change far less often than the game, so give them their own long-lived cache entries.
        codeSplitting: {
          groups: [
            { name: 'phaser', test: /node_modules[\\/]phaser[\\/]/ },
            { name: 'three', test: /node_modules[\\/](three|postprocessing)[\\/]/ },
          ],
        },
      },
    },
  },
});
