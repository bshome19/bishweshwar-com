// Checks the built site in dist/. Run `npm run build` first.
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve(import.meta.dirname, '../dist');
const ORIGIN = 'https://www.bishweshwar.com';

if (!fs.existsSync(DIST)) {
  console.error('dist/ does not exist. Run `npm run build` first.');
  process.exit(1);
}

const problems = [];
const check = (ok, message) => ok || problems.push(message);
const read = (file) => fs.readFileSync(path.join(DIST, file), 'utf8');

const files = new Set(
  fs
    .readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(DIST, path.join(entry.parentPath, entry.name)))
);
const pages = new Map([...files].filter((f) => f.endsWith('.html')).map((f) => [f, read(f)]));
const urlOf = (file) => '/' + file.replace(/index\.html$/, '');
const idsOf = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const ids = new Map([...pages].map(([file, html]) => [urlOf(file), new Set(idsOf(html))]));

/** Finds the file for a path. Without its trailing slash, a page address would cause a redirect. */
const resolves = (pathname) =>
  pathname.endsWith('/')
    ? files.has(`${pathname.slice(1)}index.html`)
    : files.has(decodeURIComponent(pathname.slice(1)));

let links = 0;
for (const [file, html] of pages) {
  const url = urlOf(file);
  const markup = html.replace(/<(script|style|pre|code)\b[\s\S]*?<\/\1>/gi, '');

  // The Content-Security-Policy blocks inline scripts, so one of these would silently not run.
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const isData = /type="application\/(ld\+)?json"/.test(attrs);
    check(/\ssrc=/.test(attrs) || isData || !body.trim(), `${url}: inline script`);
    if (isData) {
      try {
        JSON.parse(body);
      } catch {
        problems.push(`${url}: invalid JSON in a script element`);
      }
    }
  }
  check(!/<[a-z][^>]*\son[a-z]+\s*=/i.test(markup), `${url}: inline event handler`);

  check(html.match(/<h1\b/g)?.length === 1, `${url}: needs exactly one h1`);
  check(/<title>[^<]+<\/title>/.test(html), `${url}: no title`);
  check(/<meta name="description" content="[^"]+"/.test(html), `${url}: no description`);
  check(/<meta property="og:image" content="[^"]+\.png"/.test(html), `${url}: no og:image`);
  if (file !== '404.html')
    check(html.includes(`<link rel="canonical" href="${ORIGIN}${url}"`), `${url}: wrong canonical link`);
  for (const [img] of markup.matchAll(/<img\b[^>]*>/g)) check(/\salt=/.test(img), `${url}: image without alt text`);

  const pageIds = idsOf(html);
  const repeated = pageIds.filter((id, i) => pageIds.indexOf(id) !== i);
  check(repeated.length === 0, `${url}: repeated id ${repeated[0]}`);

  check(!html.includes('katex-error'), `${url}: a formula did not render`);
  const text = markup.replace(/<annotation[\s\S]*?<\/annotation>/g, '').replace(/<[^>]+>/g, '');
  check(!/\*\*[^\s*]|\\(frac|text|times)\b/.test(text), `${url}: Markdown left in the text`);

  for (const [, raw] of markup.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    const target = new URL(raw.replaceAll('&amp;', '&'), ORIGIN + url);
    if (target.origin !== ORIGIN) continue;
    links++;
    check(resolves(target.pathname), `${url}: broken link ${raw}`);
    const anchor = decodeURIComponent(target.hash.slice(1));
    if (anchor) check(ids.get(target.pathname)?.has(anchor), `${url}: no such section ${raw}`);
  }
}

for (const line of read('_redirects').trim().split('\n')) {
  const [from, to, status] = line.split(/\s+/);
  check(status === '301' && resolves(to), `_redirects: ${from} goes to ${to}, which does not exist`);
  check(!resolves(from), `_redirects: ${from} hides an existing page`);
}

const headers = read('_headers');
check(/script-src 'self';/.test(headers), '_headers: script-src must be exactly self');
check(/Strict-Transport-Security:/.test(headers), '_headers: no HSTS');
check(
  /\/_astro\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/.test(headers),
  '_headers: assets are not cached'
);

const expires = /^Expires: (.+)$/m.exec(read('.well-known/security.txt'))?.[1];
check(Date.parse(expires) > Date.now(), '.well-known/security.txt: it has expired, so set a new Expires date');

const search = /<script[^>]*id="learn-search-data"[^>]*>([\s\S]*?)<\/script>/.exec(pages.get('learn/index.html'));
const concepts = JSON.parse(search?.[1] ?? '[]').filter((item) =>
  item.href.startsWith('/learn/interview-map/?concept=')
);
check(concepts.length === 40, `/learn/: the search has ${concepts.length} of 40 map topics`);

check(read('robots.txt').includes(`Sitemap: ${ORIGIN}/sitemap-index.xml`), 'robots.txt: no sitemap');
const sitemap = [...read('sitemap-0.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
for (const url of ids.keys()) if (url !== '/404.html') check(sitemap.includes(url), `sitemap: ${url} is missing`);

if (problems.length) {
  console.error(`${problems.length} problems:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`${pages.size} pages and ${links} internal links are fine.`);
