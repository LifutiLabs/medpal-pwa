import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import dyadComponentTagger from '@dyad-sh/react-vite-component-tagger';

export default defineConfig(() => {
  const icon = fs.readFileSync(new URL('./public/medpal-icon.png', import.meta.url));
  // PNG stores the intrinsic width and height in its IHDR chunk.
  const iconSize = `${icon.readUInt32BE(16)}x${icon.readUInt32BE(20)}`;
  // A unique id per build. Phones compare it with /version.json to update themselves.
  const appVersion = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [dyadComponentTagger(),
      {
        // Publishes the build id at /version.json (never precached, always fetched fresh).
        name: 'medpal-version-file',
        apply: 'build',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: appVersion }) + '\n' });
        },
      },
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['medpal-icon.png'],
        manifest: {
          id: '/',
          name: 'MedPal Logger',
          short_name: 'MedPal',
          description: 'Daily vitals, medications, and caregiver reports in one place.',
          // Android colours its bottom navigation bar from this (fixed at install): teal matches both themes.
          theme_color: '#0F766E',
          background_color: '#F8FAFC',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [{ src: '/medpal-icon.png', sizes: iconSize, type: 'image/png', purpose: 'any' }],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          // Pages come from the network when online, so a page never points at code
          // files from an older release. The stored copy is used only when offline.
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: { cacheName: 'medpal-pages', networkTimeoutSeconds: 5 },
            },
          ],
        },
        devOptions: {
          // The Dyad preview already registers its own worker at the root scope.
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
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
