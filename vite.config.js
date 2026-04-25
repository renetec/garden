import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';

// sql.js's package.json maps "browser" → sql-wasm-browser.js, a UMD bundle
// without a real default export — Vite can't synthesize one. Use a regex alias
// that only rewrites the bare specifier "sql.js" (not nested paths) to the CJS
// UMD build that DOES expose `module.exports.default = initSqlJs`.
export default {
  plugins: [tailwindcss(), sveltekit()],
  server: {
    fs: { allow: ['..'] },
  },
  resolve: {
    alias: [
      { find: /^sql\.js$/, replacement: 'sql.js/dist/sql-wasm.js' },
    ],
  },
  optimizeDeps: {
    include: ['sql.js/dist/sql-wasm.js'],
  },
};
