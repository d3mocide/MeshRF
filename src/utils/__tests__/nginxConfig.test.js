// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

// nginx.conf is not exercised by any other test, and one ordering mistake in
// it took down every basemap tile in v2.0.0: `rewrite ... break` stops all
// later rewrite-module directives in the location, including `set`, so a
// variable set after it is empty when proxy_pass reads it.
const conf = fs.readFileSync(new URL('../../../nginx.conf', import.meta.url), 'utf8');

/** Directive lines (comments stripped) of every `location` block. */
function locations(text) {
  const lines = text.split('\n').map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean);
  const blocks = [];
  let current = null;
  let depth = 0;
  for (const line of lines) {
    if (current === null && line.startsWith('location')) {
      current = { header: line, body: [] };
      depth = 0;
    }
    if (current) {
      depth += (line.match(/{/g) || []).length - (line.match(/}/g) || []).length;
      current.body.push(line);
      if (depth === 0 && line.includes('}')) {
        blocks.push(current);
        current = null;
      }
    }
  }
  return blocks;
}

describe('nginx.conf', () => {
  const blocks = locations(conf);

  it('finds the proxied locations', () => {
    const headers = blocks.map((b) => b.header).join('\n');
    expect(headers).toContain('/api/');
    expect(headers).toContain('/basemaps/');
  });

  it('serves .mjs as JavaScript, keeping the stock MIME map', () => {
    // MapLibre's worker is an .mjs module; browsers refuse to run a module
    // served as application/octet-stream (nginx's stock mime.types has no
    // .mjs). A `types` block replaces the inherited map, so the stock file
    // must be included before it.
    const code = conf.replace(/#.*$/gm, '');
    const include = code.indexOf('include /etc/nginx/mime.types;');
    const types = code.search(/types\s*{[^}]*\btext\/javascript\s+mjs;/);
    expect(include).toBeGreaterThanOrEqual(0);
    expect(types).toBeGreaterThan(include);
  });

  it('returns 404 for a missing hashed asset instead of the app shell', () => {
    // A page still running an older bundle (service worker cache) requests
    // asset hashes that are gone. With the SPA fallback it got index.html
    // and a misleading MIME-type error; it must get a 404.
    const assets = blocks.find((b) => /^location\s+\/assets\/\s*{/.test(b.header));
    expect(assets, 'no `location /assets/` block').toBeDefined();
    expect(assets.body).toContain('try_files $uri =404;');
  });

  it('never lets HTTP caches keep the service worker or runtime config', () => {
    const exact = (path) => blocks.find((b) => b.header.startsWith(`location = ${path} `));
    expect(exact('/sw.js')?.body).toContain('add_header Cache-Control "no-cache";');
    expect(exact('/env-config.js')?.body).toContain('add_header Cache-Control "no-store";');
  });

  it.each(blocks.map((b) => [b.header, b]))(
    'sets every proxy_pass variable before any `rewrite ... break` (%s)',
    (_header, block) => {
      const breakAt = block.body.findIndex((l) => /^rewrite\s.*\sbreak;$/.test(l));
      const pass = block.body.find((l) => l.startsWith('proxy_pass'));
      if (breakAt === -1 || !pass) return;
      for (const [, name] of pass.matchAll(/\$([a-z_]+)/g)) {
        const setAt = block.body.findIndex((l) => l.startsWith(`set $${name} `));
        expect(setAt, `$${name} is never set`).toBeGreaterThanOrEqual(0);
        expect(setAt, `set $${name} comes after rewrite...break, so it never runs`).toBeLessThan(breakAt);
      }
    },
  );
});
