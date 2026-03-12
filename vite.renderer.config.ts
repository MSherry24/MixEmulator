import { defineConfig } from 'vite';

// @vitejs/plugin-react is ESM-only, use dynamic import to avoid CJS/ESM conflict
export default defineConfig(async () => {
  const { default: react } = await import('@vitejs/plugin-react');
  return {
    plugins: [react()],
  };
});
