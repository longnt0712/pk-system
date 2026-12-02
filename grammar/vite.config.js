import { defineConfig } from 'vite';
import { load } from 'js-yaml';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { basename, extname, join, resolve, sep } from 'node:path';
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

// While testing locally, serve the main site's images (logo) so the header looks as it will on ieltsroom.com.
function sharedSiteAssets() {
  const types = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const root = join(siteDir, 'assets');
  return {
    name: 'shared-site-assets',
    configureServer(server) {
      server.middlewares.use('/assets/', (req, res, next) => {
        const file = join(root, decodeURIComponent((req.url || '').split('?')[0]));
        const type = types[extname(file).toLowerCase()];
        if (!type || !file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) { return next(); }
        res.setHeader('Content-Type', type);
        createReadStream(file).pipe(res);
      });
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [yamlContent(), sharedSiteAssets()],
  build: {
    outDir: resolve(siteDir, 'grammar'),
    emptyOutDir: true
  },
  server: { port: 5180, strictPort: true }
});
