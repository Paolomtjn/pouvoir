import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Liste tous les fichiers du jeu pour que le service worker les mette en cache dès la première visite :
// ensuite le jeu marche entièrement hors ligne (mode avion compris).
function precache(): Plugin {
  return {
    name: 'pouvoir-precache',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png', ...Object.keys(bundle)];
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify({ v: Date.now(), files: [...new Set(files)] }) });
    },
  };
}

export default defineConfig({
  plugins: [react(), precache()],
  base: './',
  server: { host: true, port: 5173 },
  build: { chunkSizeWarningLimit: 4000 },
  // 2R-01 : la simulation tourne aussi dans un web worker (format module, pour iPad et la Mac app)
  worker: { format: 'es' },
});
