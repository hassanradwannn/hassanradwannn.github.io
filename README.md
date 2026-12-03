# Hassan Radwan — personal engineering archive

A static, content-first Astro portfolio for https://hassanradwan.me. Strict black/white workstation framing, normal navigation, two evidence-bounded case studies, and no client-side application runtime. The decorative workbench and diagrams are not project screenshots.

## Local use

Requires Node >=22.23.4 and npm >=9.6.5 (Node24+ recommended; tested locally with Node26.1.0). From this repository:

    npm ci
    npm run check
    npm run build
    npm test
    npm run preview -- --port 4321

Open http://127.0.0.1:4321. For editing, use `npm run dev` instead. Stop your preview before browser tests: the test runner starts its own production preview and refuses to reuse another process on port4321.

    npm run test:browser

The browser suite uses local Chrome on this Windows host. Elsewhere, set CHROME_PATH to a browser executable or run `npx playwright install chromium`. EVIDENCE_DIR optionally sets the screenshot/JSON output directory; default output stays ignored under test-results/. It covers360/390/768/1440px, static navigation/direct refresh, keyboard focus/disclosure, no-JavaScript navigation, reduced motion, 200%-equivalent reflow, touch targets and axe WCAG checks. The reflow check is CSS-viewport equivalence, not a physical browser zoom action.

## Content and structure

- `src/content/work/*.md`: schema-checked published case studies. `published: false` excludes an entry from every index, route and sitemap.
- `src/content.config.ts`: required metadata and source URL schema.
- `src/pages/`: static homepage, archive, case study routes, sitemap and404.
- `src/components/`: reusable window, project row and explanatory architecture figures.
- `src/styles/global.css`: 1-bit tokens, responsive layout, focus, reduced motion and print.
- `public/`: original artwork, favicon,1200×630 social PNG, robots, CNAME and font license notices.
- Fonts: locally bundled Silkscreen and IBM Plex Mono, served from this site. License notices live in public/fonts/. No font CDN, analytics, external API, backend, tracking or account integration.

Project copy distinguishes team attribution, source inspection, documented behavior, historical reports and unverified runtime behavior. The hotel project has multiple contributors; file-level individual authorship is not assumed. ASURT credits the existing team simulator and upstream platforms. The Windows/WSL integration direction is distinct from the historical WSL driver investigation. No runtime benchmarks are advertised.

## Missing content (not public placeholders)

OneCode and Chartyflow await the user's actual contribution details and evidence. No public stories are invented for them. No X link, résumé or email address is guessed. GitHub is verified, and LinkedIn is verified through the GitHub user's public social_accounts endpoint. Further non-simulator racing-team responsibilities and hotel component-level attribution require source material before being added.

Private candidate inventories, provenance, screenshots, checks and checkpoint are kept outside this public repository in the task's local evidence folder. Never copy private raw project material, local system paths or conversations into public/ or the content collection.

## Deployment — review first

This task does not commit, push, publish or change GitHub/domain settings. CNAME remains hassanradwan.me at the root and in public/; Astro copies the public copy into dist/CNAME. Routes are real directory/index.html files, not SPA history fallback. /404.html is the Pages fallback; canonical URLs, sitemap and social URLs use the custom domain.

After parent review and separate publication authorization:

1. Commit/push the reviewed source (not done by the implementation task).
2. In GitHub Settings → Pages, select GitHub Actions as the build source. The previous branch-root coming-soon setup cannot build Astro. Do not merely upload src/ or continue serving the old branch-root mode.
3. Run the manual "Deploy reviewed portfolio to GitHub Pages" workflow. There is intentionally no push trigger. It checks/builds the source and uploads only dist/.
4. Confirm the custom domain remains configured, HTTPS is enforced, and direct visits/refreshes to /work/asurt/ and /work/hotel-reservation/ work on the real Pages host.

The workflow is prepared but has NOT run remotely. DNS, live Pages deployment and social crawler caching remain publication-time checks. Official actions are pinned to commits resolved through the public GitHub API during implementation.