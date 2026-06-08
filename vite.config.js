import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true },
  // Conserva los nombres de funciones/clases en el build para que el component
  // stack de React sea legible en producción al diagnosticar errores.
  esbuild: { keepNames: true }
});
