import { defineConfig } from 'vite';

// Tauri sirve la interfaz desde este servidor en `npm run dev` y desde dist/ en la versión final.
export default defineConfig({
  base: './',
  clearScreen: false,
  esbuild: { jsx: 'automatic' },
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022' },
});
