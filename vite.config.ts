import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: '/zhuyinbattle/',
    plugins: [
      react(),
      tailwindcss(),
      // Copies the 78,000+ offline Zhuyin phrase index into dist/ so static
      // hosting (e.g. GitHub Pages) can lazy-load it when backend /api/* is absent.
      {
        name: 'copy-static-offline-phrase-index',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcPhraseIndex = path.resolve(__dirname, 'src/server/zhuyinPhraseIndex.json');
          const distPhraseIndex = path.resolve(distDir, 'zhuyinPhraseIndex.json');
          if (fs.existsSync(distDir) && fs.existsSync(srcPhraseIndex)) {
            fs.copyFileSync(srcPhraseIndex, distPhraseIndex);
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
