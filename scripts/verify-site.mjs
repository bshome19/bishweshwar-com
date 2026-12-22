import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function loadMindMapData() {
  const sourcePath = path.join(ROOT, 'src/data/interviewMindMap.ts');
  const source = fs.readFileSync(sourcePath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: sourcePath,
  });
  const encoded = Buffer.from(transpiled.outputText, 'utf8').toString('base64');
  return import(`data:text/javascript;base64,${encoded}`);
}

function collectHtmlFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectHtmlFiles(fullPath));
    } else if (entry.name.endsWith('.html')) {
      results.push(fullPath);
    }
  }
  return results;
}

function routeToDistFile(route) {
  const clean = route.split('?')[0].split('#')[0];
  if (clean === '/' || clean === '') return path.join(DIST, 'index.html');
  const trimmed = clean.replace(/^\/+/, '');
  const asIndex = path.join(DIST, trimmed, 'index.html');
  if (fs.existsSync(asIndex)) return asIndex;
  return path.join(DIST, trimmed);
}

async function run() {
  assert.ok(fs.existsSync(DIST), 'dist/ directory does not exist — run npm run build first');

  // 1. Ensure reference HTML was never committed/copied into repo or public/dist
  const forbiddenNames = ['senior_backend_cloud_systems_interview_preparation_guide.html'];
  for (const name of forbiddenNames) {
    assert.equal(fs.existsSync(path.join(ROOT, name)), false, `Reference file must not exist at root: ${name}`);
    assert.equal(fs.existsSync(path.join(ROOT, 'public', name)), false, `Reference file must not exist in public/: ${name}`);
    assert.equal(fs.existsSync(path.join(DIST, name)), false, `Reference file must not exist in dist/: ${name}`);
  }

  // 2. Load and validate src/data/interviewMindMap.ts
  const {
    INTERVIEW_MIND_MAP_PILLARS: pillars,
    INTERVIEW_GLOSSARY: glossary,
    TOTAL_MIND_MAP_CONCEPTS: totalConcepts,
  } = await loadMindMapData();

  assert.equal(pillars.length, 5, 'Expected exactly 5 mind map pillars');
  assert.deepEqual(
    pillars.map((p) => p.id),
    ['go', 'db', 'aws', 'k8s', 'sys'],
    'Unexpected pillar IDs'
  );
  assert.equal(totalConcepts, 40, 'Expected exactly 40 mind map concepts');
  assert.equal(glossary.length, 30, 'Expected exactly 30 glossary terms');

  const seenConceptIds = new Set();
  const lessonUrls = new Set();
  for (const pillar of pillars) {
    assert.equal(pillar.nodes.length, 8, `Expected 8 concepts in pillar ${pillar.id}`);
    for (const node of pillar.nodes) {
      assert.equal(seenConceptIds.has(node.id), false, `Duplicate concept ID: ${node.id}`);
      seenConceptIds.add(node.id);
      assert.ok(node.title.trim().length > 0, `Empty title for ${node.id}`);
      assert.ok(node.points.length >= 3, `Expected >= 3 points for ${node.id}`);
      assert.ok(node.trap.trim().length > 0, `Empty trap for ${node.id}`);
      assert.ok(node.question.trim().length > 0, `Empty question for ${node.id}`);

      if (node.lessonUrl) {
        assert.ok(
          node.lessonUrl.startsWith('/learn/') && node.lessonUrl.endsWith('/'),
          `lessonUrl should be canonical /learn/.../ path: ${node.lessonUrl}`
        );
        const targetFile = routeToDistFile(node.lessonUrl);
        assert.ok(
          fs.existsSync(targetFile),
          `Broken lessonUrl "${node.lessonUrl}" in concept "${node.id}" (missing ${path.relative(ROOT, targetFile)})`
        );
        lessonUrls.add(node.lessonUrl);
      }
    }
  }

  const seenGlossaryTerms = new Set();
  for (const entry of glossary) {
    assert.equal(seenGlossaryTerms.has(entry.term), false, `Duplicate glossary term: ${entry.term}`);
    seenGlossaryTerms.add(entry.term);
    assert.ok(entry.full.trim().length > 0 && entry.desc.trim().length > 0, `Incomplete glossary entry: ${entry.term}`);
  }

  // 3. Company-agnostic content guard on mind map and new Phase 2 tracks
  const evergreenFiles = [
    path.join(ROOT, 'src/data/interviewMindMap.ts'),
    path.join(ROOT, 'src/content/learn/golang-internals/01-memory-receivers-and-defer.md'),
    path.join(ROOT, 'src/content/learn/golang-internals/02-concurrency-channels-and-worker-pools.md'),
    path.join(ROOT, 'src/content/learn/golang-internals/03-production-hardening-and-profiling.md'),
    path.join(ROOT, 'src/content/learn/containers-kubernetes/01-docker-internals-and-multistage-builds.md'),
    path.join(ROOT, 'src/content/learn/containers-kubernetes/02-kubernetes-architecture-and-production-triage.md'),
  ];
  const bannedPattern = /\b(netgear|round\s*1|round\s*2)\b/i;
  for (const file of evergreenFiles) {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(
      bannedPattern.test(text),
      false,
      `Found company/interview-round reference in evergreen file: ${path.relative(ROOT, file)}`
    );
  }

  // 4. Verify _headers & _redirects
  const headersContent = fs.readFileSync(path.join(DIST, '_headers'), 'utf8');
  assert.match(headersContent, /Content-Security-Policy:/, 'Missing Content-Security-Policy in _headers');
  assert.match(headersContent, /script-src 'self'(?!\s*'unsafe-inline')/, 'CSP script-src must be strict self without unsafe-inline');
  assert.match(headersContent, /Strict-Transport-Security:/, 'Missing HSTS header in _headers');
  assert.match(headersContent, /Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/, 'Missing immutable _astro cache header');

  const redirectsContent = fs.readFileSync(path.join(DIST, '_redirects'), 'utf8');
  assert.match(redirectsContent, /^\/interview-prep\s+\/learn\/interview-map\/\s+301$/m, 'Missing /interview-prep 301 redirect');
  assert.match(redirectsContent, /^\/interview-prep\/\s+\/learn\/interview-map\/\s+301$/m, 'Missing /interview-prep/ 301 redirect');

  // 5. Verify LearnSearch JSON index includes all 40 mind-map concepts
  const learnIndexHtml = fs.readFileSync(path.join(DIST, 'learn/index.html'), 'utf8');
  const searchDataMatch = learnIndexHtml.match(/<script[^>]*id="learn-search-data"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(searchDataMatch, 'Missing #learn-search-data script in dist/learn/index.html');
  const searchData = JSON.parse(searchDataMatch[1]);
  const indexedMindMapUrls = new Set(
    searchData.filter((item) => item.href?.startsWith('/learn/interview-map/?concept=')).map((item) => item.href)
  );
  assert.equal(
    indexedMindMapUrls.size,
    40,
    `Expected 40 mind-map concepts indexed in LearnSearch, found ${indexedMindMapUrls.size}`
  );

  // 6. Strict CSP static audit across all built HTML files
  const htmlFiles = collectHtmlFiles(DIST);
  assert.ok(htmlFiles.length > 0, 'No HTML files found in dist/');
  for (const htmlFile of htmlFiles) {
    const html = fs.readFileSync(htmlFile, 'utf8');
    const rel = path.relative(ROOT, htmlFile);

    // Check every <script> tag
    const scriptTags = html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi);
    for (const match of scriptTags) {
      const attrs = match[1];
      const body = match[2].trim();
      const hasSrc = /\bsrc\s*=/.test(attrs);
      const isDataBlock = /\btype\s*=\s*["']application\/(ld\+json|json)["']/i.test(attrs);
      assert.ok(
        hasSrc || isDataBlock || body === '',
        `Disallowed inline executable <script> found in ${rel}`
      );
    }

    // Strip code/pre/script/style blocks before scanning for inline HTML event handlers
    const stripped = html
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '')
      .replace(/<pre\b[\s\S]*?<\/pre>/gi, '')
      .replace(/<code\b[\s\S]*?<\/code>/gi, '');
    const inlineHandler = /<[a-z][^>]*\s+on[a-z]+\s*=/i.exec(stripped);
    assert.equal(
      inlineHandler,
      null,
      `Disallowed inline event handler found in ${rel}: ${inlineHandler?.[0] || ''}`
    );
  }

  // 7. HTTP 200 smoke test serving dist/ over localhost
  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    const filePath = routeToDistFile(urlPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const smokeRoutes = [
      '/',
      '/about/',
      '/experience/',
      '/projects/',
      '/labs/',
      '/learn/',
      '/learn/playground/',
      '/learn/interview-map/',
      '/blog/',
      '/resume/',
      '/contact/',
      ...lessonUrls,
    ];

    for (const route of smokeRoutes) {
      const response = await fetch(`${baseUrl}${route}`);
      assert.equal(response.status, 200, `Expected HTTP 200 for ${route}, got ${response.status}`);
      const html = await response.text();
      assert.match(html, /<link rel="canonical" href="https:\/\/www\.bishweshwar\.com/, `Missing canonical link on ${route}`);
      assert.match(html, /<meta property="og:title"/, `Missing og:title on ${route}`);
      assert.match(html, /<meta property="og:description"/, `Missing og:description on ${route}`);
      assert.match(html, /<meta property="og:image" content="https:\/\/www\.bishweshwar\.com\/og-image\.png"/, `Expected PNG og:image on ${route}`);
      assert.match(html, /<meta property="og:image:width" content="1200"/, `Missing og:image:width on ${route}`);
      assert.match(html, /<meta property="og:image:height" content="630"/, `Missing og:image:height on ${route}`);
      assert.match(html, /<meta property="og:url"/, `Missing og:url on ${route}`);
      assert.match(html, /<meta name="twitter:card"/, `Missing twitter:card on ${route}`);
    }

    // Check interview-map LearningResource schema
    const mapRes = await fetch(`${baseUrl}/learn/interview-map/`);
    const mapHtml = await mapRes.text();
    assert.match(mapHtml, /"@type":"LearningResource"/, 'Missing LearningResource JSON-LD on /learn/interview-map/');

    // Verify public assets return 200
    for (const asset of ['/theme-init.js', '/site.webmanifest', '/og-image.png', '/apple-touch-icon.png', '/favicon.svg', '/robots.txt', '/sitemap.xml', '/sitemap-index.xml']) {
      const res = await fetch(`${baseUrl}${asset}`);
      assert.equal(res.status, 200, `Expected HTTP 200 for asset ${asset}, got ${res.status}`);
    }

    // Verify robots.txt and sitemap-index.xml contents
    const robotsTxt = await (await fetch(`${baseUrl}/robots.txt`)).text();
    assert.match(
      robotsTxt,
      /^Sitemap:\s*https:\/\/www\.bishweshwar\.com\/sitemap-index\.xml$/m,
      'robots.txt must declare canonical sitemap-index.xml'
    );
    const sitemapIndexXml = await (await fetch(`${baseUrl}/sitemap-index.xml`)).text();
    assert.match(
      sitemapIndexXml,
      /https:\/\/www\.bishweshwar\.com\/sitemap-0\.xml/,
      'sitemap-index.xml must reference canonical sitemap-0.xml'
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(
    `OK: ${pillars.length} pillars, ${totalConcepts} unique concepts, ${lessonUrls.size} unique lessonUrl routes verified, ${glossary.length} glossary terms, ${htmlFiles.length} HTML files passed strict CSP audit, and HTTP 200 smoke checks passed.`
  );
}

run().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
