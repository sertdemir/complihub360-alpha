/// <reference types="vitest/config" />
import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { mockApiPlugin } from '../vs1-demo/ui/vite-plugin-mock-api';

const here = path.dirname(fileURLToPath(import.meta.url));
const UI = path.resolve(here, '../vs1-demo/ui');

/**
 * Die Seiten des Web-Cockpits laufen hier unverändert. Zwei Bausteine tauscht
 * die App gegen eigene: die Hülle und die Karte (im Hologramm-Look gibt es
 * keine Karten, nur Linien).
 */
const SWAP: Record<string, string> = {
  [path.join(UI, 'src/components/admin/AdminShell.tsx')]: path.join(here, 'src/shell/AdminShell.tsx'),
  [path.join(UI, 'src/components/ui/Card.tsx')]: path.join(here, 'src/shell/Card.tsx'),
};
function swapPlugin(): Plugin {
  return {
    name: 'c360-desktop-swap',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !/(AdminShell|\/Card)$/.test(source)) return null;
      const hit = await this.resolve(source, importer, { ...options, skipSelf: true });
      return hit ? SWAP[hit.id.split('?')[0]] ?? hit : null;
    },
  };
}

/** Nur die Sprachdateien aus dem Web-Public-Ordner, nicht dessen Bilder. */
function localesPlugin(): Plugin {
  let outDir = '';
  return {
    name: 'c360-desktop-locales',
    // Nur beim echten Build: Vitest ruft dieselbe Konfiguration auf.
    apply: (_config, env) => env.command === 'build' && !process.env.VITEST,
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      const src = path.join(UI, 'public/locales');
      if (outDir && existsSync(src)) cpSync(src, path.join(outDir, 'locales'), { recursive: true });
    },
  };
}

export default defineConfig(({ command }) => ({
  root: here,
  plugins: [swapPlugin(), react(), mockApiPlugin(), localesPlugin()],
  publicDir: command === 'serve' ? path.join(UI, 'public') : false,
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router-dom', 'react-i18next', 'i18next', 'framer-motion', 'zustand'],
    alias: {
      '@ui': path.join(UI, 'src'),
      '@complihub/compliance-engine': path.resolve(here, '../../packages/compliance-engine/index.ts'),
      '@': path.join(UI, 'src'),
    },
  },
  // Die Umgebung (Staging, Beta, Live) wählt der Nutzer zur Laufzeit. Der
  // Web-Code liest sie aus import.meta.env — hier zeigen diese Namen auf das,
  // was src/env.ts vor allem anderen ablegt.
  define: {
    'import.meta.env.VITE_API_URL': 'globalThis.__C360_ENV__.apiUrl',
    'import.meta.env.VITE_SUPABASE_URL': 'globalThis.__C360_ENV__.supabaseUrl',
    'import.meta.env.VITE_SUPABASE_ANON_KEY': 'globalThis.__C360_ENV__.supabaseAnonKey',
    // Nie in der App: Demo-Login und Server-Schlüssel.
    'import.meta.env.VITE_DEMO_LOGIN': '"0"',
    'import.meta.env.VITE_DEV_API_KEY': '""',
  },
  clearScreen: false,
  server: { port: 1420, strictPort: true, fs: { allow: [path.resolve(here, '../..')] } },
  build: { target: 'safari15', outDir: 'dist', emptyOutDir: true },
  test: { globals: true, environment: 'happy-dom', include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['./src/test-setup.ts'] },
}));
