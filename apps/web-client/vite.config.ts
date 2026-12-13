import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const apiTarget = process.env.VITE_API_TARGET || 'http://127.0.0.1:3001';
const wsTarget = apiTarget.replace(/^http/, 'ws');

export default defineConfig(({ command, mode }) => ({
  define: {
    __WEATHER_DEBUG__: JSON.stringify(command === 'serve' || mode === 'weather-dev'),
  },
  plugins: [react(), tailwindcss()],
  css: {
    // Chrome 78 会忽略整个级联层。旧浏览器按生成顺序读取同一套布局规则。
    postcss: {
      plugins: [{
        postcssPlugin: 'legacy-hud-layers',
        OnceExit(root) {
          root.walkAtRules('layer', layer => {
            if (layer.nodes) layer.replaceWith(...layer.nodes.slice());
            else layer.remove();
          });
        },
      }],
    },
  },
  resolve: {
    alias: {
      '@worlds/registry': path.resolve(repoRoot, 'worlds/registry.ts'),
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/admin': { target: apiTarget, changeOrigin: true },
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/redeem': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/ws': {
        target: wsTarget,
        ws: true,
        changeOrigin: true,
      },
    },
    watch: {
      ignored: ['**/.worktrees/**'],
    },
    fs: {
      allow: [repoRoot],
    },
  },
  optimizeDeps: {
    exclude: ['@dimforge/rapier3d-compat'],
  },
  build: {
    target: 'chrome78',
    chunkSizeWarningLimit: 900,
  },
}));
