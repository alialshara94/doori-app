/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API = process.env.VITE_API_PROXY ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Google's sign-in button needs this on http://localhost.
    headers: { 'Referrer-Policy': 'no-referrer-when-downgrade' },
    // In dev the browser talks to Vite only; Vite forwards api + websocket calls.
    proxy: {
      '/api': API,
      '/socket.io': { target: API, ws: true },
    },
  },
  test: {
    environment: 'jsdom',
  },
});
