# bishweshwar.com

The source of [www.bishweshwar.com](https://www.bishweshwar.com): my projects, writing, resume and 48 lessons on system design, with simulators you can run in the browser.

It is a static site built with [Astro](https://astro.build) and TypeScript. There is no server, no tracking and no third-party script.

## Run it

You need Node 22.23.4 or later.

```bash
npm ci
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Starts a local server that reloads as you edit |
| `npm run build` | Writes the site to `dist/` |
| `npm run preview` | Serves `dist/` |
| `npm run check` | Checks types in `.astro` and `.ts` files |
| `npm run lint` | Runs ESLint and checks formatting |
| `npm run format` | Formats the code with Prettier |
| `npm run test:unit` | Tests the simulators and the interview map |
| `npm run test:site` | Checks the built site: links, anchors, metadata, formulas and the security policy |
| `npm test` | Runs both tests. Build first |

## Where things are

| Path | Contents |
|---|---|
| `src/content/` | Lessons, posts, projects and labs in Markdown. `src/content.config.ts` checks their front matter |
| `src/data/` | Resume, navigation, learning tracks and the interview map |
| `src/lib/sim/` | Simulator logic, without any DOM code, so it can be tested |
| `src/components/sim/` | The interface of each simulator |
| `src/lib/mindmap/` | Layout and behaviour of the interview map |
| `src/styles/global.css` | Colours, type and shared styles for both themes |
| `public/` | Files copied as they are, including `_headers` and `_redirects` for Cloudflare Pages |

## Add a lesson

Create `src/content/learn/<track>/<number>-<name>.md`. The number sorts files on disk and is not part of the address. The build fails if a field is missing, or if a prerequisite does not exist.

## Security policy

`public/_headers` only allows scripts from the site itself. Inline scripts don't run, and `npm run test:site` fails if one gets into a page.

## License

The code is under the [MIT License](LICENSE). The articles, lessons and resume are © Bishweshwar Shome, all rights reserved.
