import { defineConfig } from 'vitest/config';

// One file, `dist/server.js`, with the kit, both apps' sources and the SDK inside, so that
// `node packages/haunt-kit-mcp/dist/server.js` starts the server from any folder.
export default defineConfig({
  build: {
    ssr: 'src/main.ts',
    outDir: 'dist',
    target: 'node20',
    minify: false,
    rollupOptions: { output: { entryFileNames: 'server.js', format: 'es' } },
  },
  ssr: { noExternal: true },
});
