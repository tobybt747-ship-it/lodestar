# Lodestar

**A local FMHY directory, with a star to steer by.**

Repository: <https://github.com/tobybt747-ship-it/lodestar>

Lodestar is a fast, local, searchable browser for the [FMHY](https://fmhy.net) directory. It
mirrors the markdown files from [`fmhy/edit`](https://github.com/fmhy/edit) into SQLite, keeps
every heading and subcategory, and serves a two-pane React UI from the same Node process. The name
is the point: a lodestar is the fixed star you navigate by, and this one lives on your machine.

- **15,494 unique links** from 25 categories plus the `unsafe.md` blocklist (the count will move as
  upstream changes).
- Full heading taxonomy, not a flattened tag soup.
- A **fully local Start Here launcher**: category cards open local views, never fmhy.net.
- A **website detail panel** for every card: description, categories, tags with confidence, mirrors,
  related links, copy, and an explicit "Open website" action. Clicking a card title or info icon
  opens details; the small external icon is the deliberate direct-open shortcut.
- A **local Downdetector-style check** inside every details panel. The server probes the site when
  the panel opens: green means the site answered, red means no response / 404 / 5xx / refused, and
  yellow means unsure (timeout, DNS failure, 403/429 or TLS restrictions). A manual recheck button
  is included.
- A **settings panel** for dark / light / system theme, five accent palettes, four typefaces,
  density and reduced motion. Preferences are stored in `localStorage`, never sent anywhere.
- Fuzzy search that waits for a **600 ms pause** before filtering, plus tag / domain / TLD filters
  and three card densities.
- A separate, clearly labelled blocklist view for `unsafe.md`.
- Conditional sync against GitHub, atomic SQLite writes, and offline operation after the first
  successful sync.
- Custom self-hosted fonts and SVG iconography. No emoji, no icon-font or favicon service.

Only two outbound fmhy.net links remain in the app chrome, both small attribution links in the
sidebar/footer. The directory's own destination cards still open their destination sites in a new
tab, as a link directory must.

![Lodestar Start Here screen](docs/lodestar.png)

![Lodestar website details with a live reachability check](docs/lodestar-detail.png)

![Lodestar appearance settings](docs/lodestar-settings.png)

## Quick start

Requires **Node 20.19+** (Node 22/24/26 also work).

```bash
npm install
npm run dev
```

Open <http://localhost:8080>. The first run fetches the FMHY markdown files, builds
`./data/fmhy.db`, and renders the browser payload. Later starts serve the cached snapshot
immediately and check upstream in the background.

If the boot service is already installed, it owns port 8080. Stop it before running a second copy:

```bash
systemctl --user stop lodestar.service
PORT=8081 npm run dev
```

`npm run dev` builds the client/server bundles and runs the production server, which keeps the
long-running process small. For Vite hot-module reloading while editing the UI:

```bash
npm run dev:hot   # also http://localhost:8080
```

`dev:hot` keeps Vite's module graph in memory and therefore uses more RAM.

### Production

```bash
npm run build
npm start
```

`npm start` serves `dist/` and the API from the same process on port 8080.

## What it is not

- Not an `fmhy.net` HTML scraper. The app only reads raw markdown from
  `https://raw.githubusercontent.com/fmhy/edit/main/docs/<file>.md`.
- Not a hosted service. There is no account, Docker, cloud dependency, or telemetry.
- Not a replacement for reading the source. The original directory and its contributors are the
  authority; this is a local reading and search layer.

## How sync works

1. One `GET /repos/fmhy/edit/commits?path=docs` call detects whether `docs/` moved. If the
   latest commit SHA matches the stored one, the sync ends there (normally under 200 ms).
2. When the commit changed, one `GET /repos/fmhy/edit/contents/docs` call lists the markdown
   files and their blob SHAs. Unchanged blobs are skipped without a raw request.
3. Changed files are fetched from `raw.githubusercontent.com` with `If-None-Match` / ETag and
   `If-Modified-Since` headers, so a `304` costs no body transfer.
4. Every current markdown source is parsed in memory. Only after the full parse succeeds does one
   SQLite transaction replace the dataset. If GitHub, DNS, or parsing fails, the previous snapshot
   remains untouched and the UI shows a non-blocking warning with the last-success timestamp.
5. The browser payload (`data/bootstrap.json` + `.gz`) is rendered by a short-lived worker process
   and atomically swapped in, so the long-running server stays around 100 MB RSS.

The GitHub API is used for change detection only. A normal sync makes one API request; a changed
sync makes two. With the default 30-minute interval this is well inside the unauthenticated
60-requests/hour limit. Raw fetches are conditional and polite. `GITHUB_TOKEN` is optional and only
raises the API ceiling.

After a successful sync the app is fully offline: SQLite and the JSON payload are local. If the
network is down on boot, the last snapshot is served and the first-run retry loop uses exponential
backoff until a sync succeeds.

## Parsing and taxonomy

The parser is a deterministic line scanner plus a small inline-markdown scanner (not regex over
rendered HTML). It handles:

- ATX headings (`#`–`######`), including headings whose labels contain markdown links and the
  decorative `►` / `▷` markers.
- Leading `🌐` (web), `⭐` / `🌟` (editor's pick) flags and other leading emoji.
- Bold/italic/zero-width marks in titles, HTML entities, link titles, and inline code.
- Multi-link bullets: the first link is the entry; mirrors and `or` alternates become aliases;
  Discord/Telegram/GitHub/Status/Subreddit/etc. links are kept as metadata, not aliases.
- Inline description links (kept as labels, metadata links removed), bare URLs, and note bullets.
  Note bullets become section-level notes, never links.
- Code fences, tables, images, anchors, `mailto:`, relative repository links, and malformed links
  without crashing.

Category paths are `[file label, ...heading labels]`, so the original hierarchy is preserved. The
file labels and order follow `docs/.vitepress/shared.ts`; the static fallback keeps first-run and
offline discovery working even if that config changes shape.

Duplicate URLs are normalised (lowercase host, `www.` stripped, trailing slash removed, tracking
parameters dropped) and stored once. All memberships are retained, and the most descriptive title
wins. Derived chips (open source, self-hosted, account, paid, extension, Android, subreddit,
tool/content) are inferred from URL patterns, description language, and heading context; confidence
is stored with each tag. Domain and TLD facets are computed from the canonical URLs.

`docs/index.md` is deliberately **not** turned into outbound fmhy.net links. The Start Here screen
is built from the local category roots, with local descriptions and local click targets.
`index.md`, `feedback.md`, `posts.md`, and `startpage.md` are site pages rather than link categories
and are not part of the item index. This keeps the entire browsing experience local.

## Live site check

Opening a details panel (card title or info icon) calls `GET /api/check?url=…` on the local server.
The server makes one polite GET request to the destination with a 1 KB range hint and an 8-second
timeout, then closes the response body. It does not use Downdetector, Cloudflare Radar, or any
third-party status API.

| Light | Meaning | Typical evidence |
| --- | --- | --- |
| Green | Reachable | HTTP 2xx / 3xx |
| Red | No response | HTTP 404 / 410 / 5xx, connection refused |
| Yellow | Unsure | timeout, DNS failure, HTTP 401/403/407/429, TLS/certificate error |

A green light means the server answered a request from this machine; it does not prove the page
will work in a browser (Cloudflare challenges, JavaScript-only sites and geographic blocks are
real). The panel says so. Localhost and private-network literals are deliberately not checked. A
recheck button reruns the probe on demand.

## Appearance

The settings panel (sliders icon in the header) offers:

- **Theme:** dark, light, or follow the OS.
- **Accent:** signal teal, amber, violet, rose, or blue, with separate light-theme values.
- **Typeface:** Geist, Instrument Sans, Newsreader (editorial serif), or the native system stack.
- **Comfort:** comfortable / compact / list density and a reduced-motion switch.

The choice is applied before paint by `public/theme-init.js`, then held in React and persisted in
`localStorage` under `lodestar-appearance`. It applies to the whole UI — cards, marks, focus rings,
buttons, tags and the logo glow.

## Unsafe handling

`unsafe.md` is imported into a separate `unsafe_sites` table. It never enters normal search or
normal result cards. A clearly labelled **Unsafe / Avoid** view shows the blocklist grouped by its
source headings, distinguishes "Blocklisted" from informational reference lists, and links to the
reference page only for the latter. Normal entries whose host exactly matches a dangerous entry are
marked with a red "Blocklisted" chip, but remain behind the warning affordance rather than being
presented as recommendations. Matching is exact on host labels; it deliberately does not use
substring matching (so `qbittorrent.org` is not flagged for a `BitTorrent` entry, and
`protectedtext.com` is not flagged for "Protected").

## Deploy to Vercel

The repo is Vercel-importable. Vercel uses the checked-in [`vercel.json`](vercel.json):

- **Build:** `npm run build:vercel` syncs FMHY once, writes `public/data/bootstrap.json`,
  `public/data/unsafe.json` and `public/data/status.json`, then builds Vite with
  `VITE_STATIC_DATA=1`.
- **Frontend:** static Vite output in `dist/`.
- **API:** `api/check.ts` is a single serverless function for the green/red/yellow site check.

What changes in static mode:

- The UI becomes a prebuilt snapshot. The header says **Static snapshot** and the Refresh button is
  hidden; there is no background sync because Vercel has no long-running process or writable DB.
- Search, filters, details, settings and the unsafe view work entirely client-side.
- The live site check still works through the serverless function.
- Set `GITHUB_TOKEN` in the Vercel project (optional) so the build-time sync gets a higher GitHub
  API limit.
- To refresh data, redeploy. A scheduled GitHub Action calling a Vercel Deploy Hook is the simplest
  way to make it update daily.

The local service path (`npm run dev` / `npm start`) remains fully dynamic with SQLite and background
sync. The Vercel build is a separate static mode, selected only by `VITE_STATIC_DATA=1`.

## Data and configuration

Data lives in `./data/`:

| File | Purpose |
| --- | --- |
| `fmhy.db` | SQLite index: items, memberships, notes, unsafe sites, cached markdown, sync state |
| `fmhy.db-wal` / `-shm` | SQLite WAL sidecars |
| `bootstrap.json` | Rendered browser payload (about 5.6 MB) |
| `bootstrap.json.gz` | Gzip version served to the browser (about 0.8 MB) |
| `bootstrap.meta.json` | Dataset version for cache invalidation |

Environment variables (also read from a local `.env` file if present):

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | HTTP port |
| `HOST` | `127.0.0.1` | Bind address |
| `SYNC_INTERVAL_MINUTES` | `30` | Minutes between background checks; minimum 1 |
| `GITHUB_TOKEN` | unset | Optional GitHub token for higher API limits |
| `DATA_DIR` | `./data` | Directory for SQLite and cache files |
| `DB_PATH` | `$DATA_DIR/fmhy.db` | Override the database path |
| `REQUEST_TIMEOUT_MS` | `20000` | GitHub/raw request timeout |

Wipe the index and re-fetch:

```bash
npm run wipe
npm run sync
```

Or remove the whole generated directory with `rm -rf data`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Build once, then serve at <http://localhost:8080> (low-memory path) |
| `npm run dev:hot` | Vite HMR development server |
| `npm run build` | Build `dist/` and `dist-server/` |
| `npm start` | Serve the production build |
| `npm test` | Parser, tag and URL unit tests (Vitest) |
| `npm run typecheck` | TypeScript checks for browser and server |
| `npm run lint` | ESLint |
| `npm run dump` | Print per-file counts, database size, samples and unsafe totals |
| `npm run sync` | Run a forced sync from the CLI |
| `npm run wipe` | Delete the index and rendered cache |

## Auto-start at boot

A systemd **user** service example lives at
[`deploy/lodestar.service.example`](deploy/lodestar.service.example). Install it with:

```bash
mkdir -p ~/.config/systemd/user
cp deploy/lodestar.service.example ~/.config/systemd/user/lodestar.service
systemctl --user daemon-reload
systemctl --user enable --now lodestar.service
sudo loginctl enable-linger "$USER"   # start at boot without logging in
```

Adjust `ExecStart` if `node` is not at `/usr/bin/node`, and set `GITHUB_TOKEN` / other variables in
`/home/toby/lodestar/.env` or in the unit's `Environment=` lines. Logs go to
`journalctl --user -u lodestar -f`.

The unit restarts on failure, and the app itself retries a failed first sync with backoff. The
installed service on this machine is enabled at `~/.config/systemd/user/lodestar.service`, with
lingering enabled so it starts without a login session.

## Attribution and licence

The Lodestar viewer code is released under the **MIT** licence (see [`LICENSE`](LICENSE)).
Directory data comes from **FMHY** at [fmhy.net](https://fmhy.net), sourced from
[`github.com/fmhy/edit`](https://github.com/fmhy/edit). The site's `.vitepress` code and config are
licensed **Apache-2.0** (Copyright © taskylizard); the directory content is maintained by the FMHY
contributors. This viewer is an independent local mirror and is not affiliated with FMHY.

The footer links back to fmhy.net and to the upstream Apache-2.0 licence. No FMHY branding is
claimed. All outbound links are third-party links; use them at your own risk.

## Verification notes

Measured on this machine with the production build:

- 15,494 unique links, 16,370 memberships, 746 URLs with more than one category, 86 notes,
  65 unsafe entries, 25 categories, 26 cached source files.
- Spot-check (source bullet count − redirect bullets − note bullets):
  - `video.md`: 981 − 19 − 15 = **947** parsed links
  - `audio.md`: 878 − 17 − 3 = **858**
  - `gaming-tools.md`: 978 − 17 − 5 = **956**
  - `educational.md`: 1,655 − 47 − 1 = **1,607**
- No-change sync: 0 added / 0 removed; **98 ms** server-side on a warm GitHub response, typically
  under 0.6 s including network.
- Production server RSS: **~96–118 MB** (SQLite + cache buffers), DB **12 MB**, gzip payload
  **~0.8 MB**.
- Warm production first-contentful paint: **~95–135 ms**, DOMContentLoaded **~80 ms**, bootstrap
  request **~10 ms** locally.
- Offline restart (network namespace with no route): root and bootstrap still return HTTP 200; a
  forced sync fails in ~66 ms and leaves the snapshot intact.
- Live check: `example.com` → green/HTTP 206; `httpbin.org/status/503` → red/HTTP 503;
  `httpbin.org/status/403` → yellow/HTTP 403.
- Browser checks at exactly 390 px and 1280 px CSS width: `body.scrollWidth === innerWidth`, no
  horizontal scroll. The 1280 px layout shows three 299 px result columns.
- A clean clone on a second port (`npm ci && PORT=8082 npm run dev`) completed the first sync in
  4.3 s and served the same 15,494 links.
- The installed user service is `enabled` and `active`, with `Linger=yes` for boot start.

## Judgement calls

- `npm run dev` builds and serves production assets rather than starting Vite, to keep the runtime
  memory under the 150 MB target. `dev:hot` is available when HMR matters more than memory.
- Four site pages (`index.md`, `feedback.md`, `posts.md`, `startpage.md`) are not directory
  categories and are skipped. **Start Here** is a local category launcher, not a set of fmhy.net
  redirects.
- `unsafe.md` entries without URLs are matched by their exact host label. Informational "fake site
  list" links are stored as references and excluded from matching.
- Favicons are requested directly from the destination site (`/favicon.ico`) only for visible,
  virtualised cards, with a deterministic letter-avatar fallback. No third-party favicon service is
  contacted.
- The cache is rendered in a worker process. This is the main reason the server stays small after a
  sync.
