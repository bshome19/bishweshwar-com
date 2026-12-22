# Bishweshwar Shome — Engineering Portfolio & Technical Knowledge Hub

> Official personal portfolio, distributed systems laboratory, and system design learning platform for **Bishweshwar Shome** ([www.bishweshwar.com](https://www.bishweshwar.com)).

[![Built with Astro](https://img.shields.io/badge/Built_with-Astro_4-FF5D01?style=flat&logo=astro)](https://astro.build/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## ⚡ Overview & Platform Highlights

This repository contains the source code for [www.bishweshwar.com](https://www.bishweshwar.com), designed as a fast, accessible, static-first systems engineering platform with zero external runtime dependencies.

### Core Sections

1. **System Design & Architecture Learning Platform (`/learn/`)**:
   - **21 Curriculum Tracks**: Covering computer architecture primitives, networking, APIs, storage internals, caching, distributed consensus, messaging, reliability, scalability, HLD/LLD, design patterns, machine coding, security, observability, cloud, AI architecture, case studies, Staff+ reviews, plus deep-dive tracks for **Golang Internals** (`golang-internals/`) and **Containers & Kubernetes** (`containers-kubernetes/`).
   - **Interactive Backend & Cloud Interview Map (`/learn/interview-map/`)**: Native pan/zoom cubic Bezier mind map covering **5 pillars**, **40 senior-level concepts**, Self-Test Mode (`Reveal Answer`), live `/` search with jump-and-center, searchable **30-term glossary**, `localStorage` mastery persistence, and deep links to `/learn/` lessons. Also aliased from `/interview-prep/` via 301 redirect.
     - Modular architecture: `src/data/interviewMindMap.ts` (typed data), `src/lib/mindmap/layout.ts` (pure tree layout & Bezier geometry), `src/lib/mindmap/controller.ts` (DOM state, pan/zoom/touch, modal, search), `src/styles/mindmap.css`, and thin `src/components/learn/InterviewMindMap.astro` wrapper.
   - **8 Interactive Simulators (`/learn/playground/`)**: Shared `SimulatorShell.astro` powering deterministic sandboxes for HTTP retries, cache eviction, consistent hashing, rate limiting, queue backpressure, LRU pointers, Little's Law capacity sizing, and PACELC trade-offs.
   - **5 Guided Learning Paths**: Role-based roadmaps from first principles through Staff/Principal architecture reviews.

2. **Featured Engineering Projects (`/projects/`)**:
   - Production systems including **RateShield** (high-throughput multi-tier rate limiting engine in Go), **Quantum Knapsack Optimizer**, and microservices architectures.

3. **Technical Laboratories (`/labs/`)**:
   - Experiments spanning Go concurrency, Rust memory models, quantum superposition simulations, distributed failover patterns, and AST analysis.

4. **Technical Writing & Publications (`/blog/`)**:
   - Articles on distributed rate limiting benchmarks, REST API design with Go Fiber & GORM, and quantum genetic algorithms.

---

## 🛠️ Architecture & Security Standards

- **Core Engine**: [Astro 4](https://astro.build/) Static Site Generation (SSG), outputting 102 static pages.
- **Type Safety**: Strict [TypeScript](https://www.typescriptlang.org/) across data models, content collections, mind map engine, and Vite-bundled client scripts.
- **Design System**: Vanilla CSS variables (`src/styles/global.css`) supporting dark and light themes via `ThemeToggle`, responsive layouts, and WCAG 2.2 AA contrast.
- **Strict CSP & Edge Headers**: `public/_headers` enforces `Content-Security-Policy` with `script-src 'self'` (zero `'unsafe-inline'`), HSTS, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and immutable `/_astro/*` caching. Theme FOUC prevention runs from external same-origin `public/theme-init.js`.
- **SEO & Social Metadata**: Schema.org JSON-LD (`Person`, `WebSite`, `TechArticle`, `LearningResource`, `BreadcrumbList`), canonical `<link rel="canonical">`, `1200×630` PNG Open Graph / Twitter Card image (`public/og-image.png`), `180×180` `public/apple-touch-icon.png`, `public/site.webmanifest`, automated `@astrojs/sitemap` (`sitemap-index.xml` / `sitemap.xml`), `public/robots.txt`, and RSS 2.0 feed.

---

## ✅ Local Verification & CI/CD

### Commands

```bash
npm ci              # Install dependencies
npm run check       # astro sync && tsc --noEmit
npx astro check     # Strict Astro + TypeScript diagnostics
npm run build       # Build static site and copy sitemap.xml
npm test            # Run scripts/verify-site.mjs integrity & smoke suite
```

### Automated Quality Gates (`scripts/verify-site.mjs`)

- Validates mind-map schema counts (5 pillars, 40 unique concepts, 30 unique glossary terms) and confirms every `lessonUrl` resolves to a built HTML route in `dist/`.
- Confirms all 40 mind-map concepts are indexed inside `/learn/` search (`#learn-search-data`).
- Runs a static CSP audit across every generated HTML file in `dist/` (blocks inline executable `<script>` tags and inline `on*=` attributes).
- Serves `dist/` over localhost and asserts HTTP `200`, canonical URLs, PNG Open Graph/Twitter metadata, `LearningResource` JSON-LD, `robots.txt`, and `sitemap-index.xml`.
- Enforces evergreen, company-agnostic content guards across the mind map and core tracks.

### GitHub Actions CI (`.github/workflows/ci.yml`)

Every `push` to `main` and every `pull_request` runs `npm ci`, `npm run check`, `npx astro check`, `npm run build`, and `npm test` on the Node version pinned in `.nvmrc`.

---

## 📄 License & Rights

- **Source Code**: Software architecture, components, and website code licensed under the [MIT License](LICENSE).
- **Content & Personal Data**: All written articles, research notes, curriculum vitae / resume data, and personal branding &copy; 2026 Bishweshwar Shome. All rights reserved.
