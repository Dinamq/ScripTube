import { defineConfig } from 'vite';

// La política de seguridad de la aplicación bloquea las conexiones del propio
// servidor de desarrollo, así que solo se retira al diseñar con `npm run ui`.
const withoutCspInDev = {
  name: 'scripttube-dev-csp',
  apply: 'serve',
  transformIndexHtml: (html) => html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, ''),
};

export default defineConfig({
  base: './',
  plugins: [withoutCspInDev],
  esbuild: { jsx: 'automatic' },
  server: { port: 5173, strictPort: true },
});
