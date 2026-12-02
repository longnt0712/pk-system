import { defineConfig } from 'vite';
import { load } from 'js-yaml';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
// The main site (ieltsroom.com) is served by IIS from richy/app; the built grammar site lives at /grammar/ inside it.
const siteDir = resolve(here, '../richy/app');

// Each topic is one YAML file in content/. Turn it into plain data when the page is built.
function yamlContent() {
  return {
    name: 'grammar-yaml',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0];
      if (!/\.ya?ml$/i.test(file)) { return null; }
      const data = load(code, { filename: basename(file) });
      return { code: `export default ${JSON.stringify(data)};`, map: null };
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [yamlContent()],
  build: {
    outDir: resolve(siteDir, 'grammar'),
    emptyOutDir: true
  },
  server: { port: 5180, strictPort: true }
});
