/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    // Sem o mock (VITE_USAR_MOCK), as chamadas a /api vão para a API local (npm run dev:api), no mesmo domínio do front.
    // API_PROXY_TARGET muda o destino (os e2e sobem a API em outra porta).
    proxy: { '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: false } },
  },
  test: {
    environment: 'jsdom',
    // Testes que carregam a aplicação inteira com vi.resetModules() (ex.: PortaoDeSessao) passam de 5 s
    // na primeira importação quando a máquina ou o CI está carregado.
    testTimeout: 20_000,
    hookTimeout: 20_000,
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
