# Cookie Cutter Maker

Draw or upload an SVG → get a print-ready cookie cutter (3MF/STL) for MakerWorld. Live at https://ccm.mxwr.de.

The geometry is built entirely in the browser. The server ([Next.js](https://nextjs.org)) delivers the pages; a small [Payload](https://payloadcms.com) backend with MongoDB holds the anonymous statistics, the interface texts and the optional visitor accounts, editable in an admin.

## Features

- Freehand drawing (mouse, touch, pen) with calm lines – the line follows the pointer on a short string, so a trembling finger draws a steady line, and keeps only the points it needs; ⇧ draws straight – and a brush preview at the line's tip, an eraser (erased parts are really removed from the strokes), undo/redo (also ⌘/Ctrl+Z, ⌘/Ctrl+Shift+Z), clear, an enlargeable drawing area with a coordinate system in real dimensions – origin at the bottom left, like at school
- Tools pen (P), line (L), eraser (E) and move (V), each with its key: whatever touches is one object. The move tool works like Figma's: a click selects an object, ⇧-click adds or takes away, a box dragged over empty space selects all it touches, a click into nothing lets go. Dragging moves (⇧ straight, Alt a copy); the frame's handles at corners and sides size it (⇧ in proportion, Alt about its middle) – lines keep their width –, just outside a corner turns it (⇧ in 15° steps; on touch a knob above the frame, or two fingers); the frame stays turned. Smart guides snap what is moved or sized onto the area's middle and the other objects' edges and middles (not with ⌘/Ctrl); nothing leaves the drawing area. Arrow keys move (⇧ further), ⌘D duplicates, ⌘C/⌘X/⌘V, ⌘A selects all, Delete removes. A copy laid down – pasted, duplicated, dragged off with Alt – stays loose while it is selected: grabbed in its frame it moves alone, whatever it touches; selecting anything else places it; the stroke width and ink of a selection can be changed
- The line tool draws point by point, straight or as Bézier curves: a click sets a point, a drag bends the line there (Alt: only the handle ahead, ⇧ 45° steps), the first point closes it, a press on one of its points picks it. Its points are edited afterwards (double click, A, or the button by the selection): anchors and handles dragged (handles may reach beyond the area), a click on the line adds a point, Delete takes one away, round or corner with Alt or the switch on the area (a finger has no Alt). Anchors snap to the area's middle and level with other anchors
- Zoom for fine details, up to 6×: two fingers, a trackpad's pinch or ⌘/Ctrl with the wheel; zoomed in, the wheel, two fingers on a trackpad or the space bar (or the wheel's button) with a drag move about, ⌘+/⌘−/⌘0 zoom in, out and back to the whole area (also the button on it). The drawing stays sharp at every zoom, the grid's ticks get finer. On touch a loupe above the finger shows what it covers; where a stylus draws, fingers move the view and a resting palm draws nothing
- Embossing: the pen has two inks – black is cut out, pink is pressed into the cookie, exactly as drawn: lines as grooves, areas as hollows, only where there is cookie (never over an opening). An embossed area is made like a hole – held by flat links in the plate (never arches): pieces closer than 4 mm (a word's letters) are linked to each other and held as one by 1–4 supports depending on its size, a piece held at one spot only gets one more of its own; links flare into it, only their ends rounded off (1 mm) – only filled, without a flange and straight up from the bed; where it touches a wall it is held there and gets a link only where it reaches more than 20 mm from any hold (a long arm at its hand), and it is joined to a wall it misses by less than 1.6 mm (no hairline gap); and instead of up to the cutting edge it reaches “Embossing from the flange” out of the plate (shown only then): from 0, flush, up to the blade height, as high as the walls. The 3D view never picks the pink filament then. The cookie around it stays open. In the 3D view the embossing is pink; the file is one piece. Beside the brush slider two dots as big as the brush, black and pink, the ink ringed – a click picks the other; with the move tool it recolors a selection
- The maker's mark: every cutter – every piece that hangs on nothing else, so shapes side by side are each signed – carries a small raised “MXWR” on top of its outer flange (up as it prints, so it prints crisp; about 9 mm above the dough in use) – where the flange runs calmest, upright where it can be, letter by letter around curves, never near a wall; mirrored cutters keep it readable. It can't be switched off; the flange is never narrower than the wall plus 3.35 mm so it always fits (the slider starts there, 4.55 mm with the default wall). `src/geometry/signature.ts`
- Templates: SVGs uploaded in the admin (see below), inserted as an outline in brush width and the pen's ink
- The bars adapt to the room: unless the card is clearly taller than wide (desktop, also enlarged), tools sit left and templates right of the drawing area, otherwise below – the area is always the largest square that fits, never narrower than the bars below it need. Below it the templates under a line with their word (“—— TEMPLATES ——”), in one row swiped sideways that fades out where more hide; the ink and brush size in one box: a tile with a dot exactly as wide as a stroke on the area, beside it “Cut out” / “Emboss” (pink when hovered or chosen) and the slider
- Desktop side by side: the drawing card is as tall as the window allows (or only as tall as area and bars, where the width limits the area); the cutter's view beside it is exactly as large and level with it, top and bottom (`--area-size`, guessed in CSS until measured). Opening “Fine-tuning” grows the cutter card alone – neither view changes
- SVG/PNG import via button or drag & drop; it lands on the drawing area and you can keep drawing. It copes with white lines on a transparent background and with pure hairlines; if no shape is found, the drawing stays and a message pops up
- Shapes inside shapes become holes (can be switched off): inner blades with a flange half as wide around them on the cookie side, never over an opening. What holds them is planned so the cutter stays easy to clean – as few connections as needed, no sharp corners:
  - holes whose flanges come close are linked flat, the closest pairs first and only as many as it takes (no criss-cross) – they form a group, held as one piece
  - groups are held one by one, the one nearest to what is held already first, each by the cheapest set of supports spread around it (two at least 90° apart, more for large groups, one for tiny ones) – short, square to the contours, flat rather than arched, apart from each other
  - open spans up to 8 mm are flat links at flange height, longer ones arched bridges: low in the middle, running into the walls with fillets measured by the real distance to the wall, always leaving room below the cutting edge for the dough
  - links and bridges blend into walls and flanges with round fillets; hairline gaps between flanges are closed, small pockets in the plate filled, larger ones rounded
  - adjustable bridge width
- Geometry tests (`pnpm test`, also in the pipeline): drawn and generated shapes must come out as one part, with nothing in the dough's room, nothing over an opening, no hairline slits or sharp corners next to inner blades, and no more arches than needed; embossing reaches exactly as deep as set and never near the cutting edge; links keep each stroke's ink. In the dev server, a “Test case” button in the corner saves the drawing on screen as a new one
- Live contour (cutting line) over the drawing, 3D preview as a turntable (floor and model turn together, can be stopped); every new cutter gets a different filament color
- 3D cookies as icons (rendered live, looking at the mouse, turning on hover) and in the background
- Dimensions in mm or inch, a name for the creation. The dimension sliders and the inner-shapes and mirror checkboxes are folded away under “Fine-tuning” (a native `<details>`, closed by default, its cookie chevron rolling over as it opens); once anything differs from the defaults, an “adjusted” badge fades in on its line, a value off its default reads “default / new value”, and reset sits at its bottom beside mirroring
- Below the cutter, under lines with their words: “—— SAVE ——” “Save as cookie” (untitled, a name is asked for first) and “Download”; “—— SHARE ——” “As a greeting card” and “As a picture”. Download opens a dialog: the creation's name above the formats (asked for while it has none, else there to change – applied before the file is built), then 3MF (recommended, with Bambu Studio's print settings) or STL, the raw model (`<name>-80mm.3mf`), the printing tips folded below them (a native `<details>` – the only place they are), the note on the maker's mark and the sun cookie for donations at its corner, its line in a row of its own below the scrolling text; the share buttons switch the share box further down to the greeting card or the picture and scroll there smoothly (at once with reduced motion), the focus along. In the box's picture view, what the link does is said above it, “Short link?” below, and the greeting card is offered as a third button under the others
- Printing tips (PLA Pure recommended) in the download dialog; error messages as popovers in neon pink, anchored with CSS anchor positioning
- Sharing: at the top the page itself; at the bottom of the page, in front of a fan of example cutters, the “Share creation” box with a picture of the cutter from above, the link to the drawing (a click copies it), saving the picture and sharing it with text and link (the complete state lives in the URL hash)
- Bake it: every creation also makes a 3D cookie in its shape – dough with a rounded edge, holes and all, icing poured a little inside the edge (narrower or left off where the shape is thin) and sprinkles on top, always the same for the same shape
- Cookie bar: “Save as cookie” (and every download) keeps the creation as such a cookie in this browser “This site uses cookies” – your own: a bar slides up from the bottom with the first scroll, sticks to the bottom of the screen and stops right above the footer; a click on a cookie opens a little menu – open it, rename it (online ones in the account too; its link's `n` along, the short link untouched), save it online or take it offline, eat it – closed it becomes a jar. Filling it is a little show: the cookie flies from its button into its place along an arc, the others make room, it plops in with crumbs; eaten ones leave with a twist
- Share as a card: in the share box, name the creation (the same name as in the drawing card's title field and the download dialog – whatever stands there is filled in), add who it is for, who it is from and a message (a little preview shows it running around the cutter) and get a link to the card's own page – one screen without scrolling: the cutter in 3D on a card, the message turning around it, downloading through the editor's dialog (name, 3MF or STL, the printing tips) and a way to the maker. A click turns the card over – on its back lies the cookie it bakes. Like every link, it all lives in the hash
- Online cookies, optional: each cookie in the jar is offline (on this device only) or online – its cloud says which, a click changes it, and saving asks. Online, it is kept in an account – on every device logged in – and has a short link: shared, its link is short, only the model (`s=`) goes to the server, everything else stays in the link. Opened and changed, saving asks whether its short link should show the new version from now on – for everyone who has it – replacing the old cookie, or whether it becomes a new cookie. Taken offline (or eaten), it is on this device only again and its short link goes – asked first. The account comes with the first cookie online: no name, no email, a passphrase of three words, some with a number, made by the server and shown once (see below)
- Example gallery: cards like the share picture – built in the admin from a creation's link (the cutter rendered from above) or from any picture in Media; five are drawn at random on every load
- German/English (i18next) under `/de` and `/en` with their own texts for search engines; `/` redirects by browser language. The interface texts can be edited in the admin (see below)
- Statistics without cookies of their own: page views (page, coarse source, device class, OS, browser, the country – looked up from the IP, which is never stored – and the browser's language) and actions (downloads, sharing, cards, imports) on our own server; the views of one page load are linked by a random visit id that lives only in the page's memory (no cookie, no storage); a view made logged in is linked to the account if it agreed when it was made or logged into (both say so; `statsConsentAt`) – pseudonymous, an account has no name or email; its id from the signed login cookie – and loses the link when the account goes – all deleted after 90 days, only the page views kept beyond, anonymously (see Statistics archive); Global Privacy Control is respected. Evaluated in the admin, optionally as a mail report (see below)
- Light/dark mode, imprint & privacy as a dialog – written in the admin as rich text, with the contact form in it – animations with `motion`, no scrolling behind open dialogs
- State in one store ([valtio](https://valtio.dev)): components read what they need themselves instead of having it passed down
- Favicon/icons, Open Graph images (en/de), manifest, `robots.txt`, `sitemap.xml` and JSON-LD

## Structure

```
src/
  app/
    (frontend)/[locale]/      the pages: /de and /en (editor), /de/card and /en/card (greeting card) – layout with meta texts
    (frontend)/next/          internal routes: track (page views – country from the IP, never stored; the account from the login cookie, if it agreed), action (statistics beacons), analytics-exclude, account/ (create, login, logout, links: a cookie online, switched to a new version, or back), shape/[code] (a short link's model), cron/stats-digest (mail report), cron/accounts (pruning, unlinking views of gone accounts, labels for unlabeled ones), fixture (dev only)
    (render)/next/render/preview  a page only the server's headless Chromium opens: draws a short link's picture (export/server-preview.ts) – own root layout, no styles, no statistics
    (payload)/                the admin (/admin) and Payload's REST API (/api) – generated by Payload; custom.scss styles the previews (legal text editor, its blocks) like the site, and the analytics' charts (`.stats-viz`)
  proxy.ts                    “/” and “/card” → /de or /en by browser language
  editor-root.tsx, editor.tsx the editor – rendered on the server as it starts (nothing drawn, the default sizes), then taken over by the browser, which brings in the link's drawing, the jar and the unit (store.ts `boot`): texts, templates, gallery handed over by the page
  editor-app.tsx              the editor's frame
  index.css                   Tailwind: the theme (colors, font sizes, breakpoints), base styles, keyframes – the site's only stylesheet
  glaze.css                   a favorite color's shades (card page, share picture) – also loaded by the admin's preview
  cn.ts                       joins class names; of conflicting utilities the later wins (tailwind-merge)
  card/                       the greeting card: card-root/card-entry (browser only), card-page (the page), greeting-card (the card that turns), card-front/card-back, card-actions (files, picture), speech-bubble, sprinkles, card-cookies (raining down), card-cutter (3D on the card), use-cutter/load-cutter, use-bites/bite (biting the cookie), card-link (what the link brings)
  store.ts                    state (valtio): actions, cutter worker, link in the hash (read once the page is hydrated: `boot`), scroll lock
  draw/                       the drawing area: draw-canvas (puts it together), use-drawing (the drawing, selection, undo – painted through the view), use-pen (drawing, erasing) with freehand (calm lines), use-line (the line tool, editing points), use-move (selecting, moving, sizing, turning, copying) with frame (matrices, the selection's frame and handles), gestures (kept on the area) and guides (smart guides), use-zoom and view (zooming, moving about), use-stage-pointer (which pointer goes to the tool, which to the view, which is a palm), loupe, use-keys, use-area-fit (its size beside or above the bars), tool-picker, draw-templates, draw-actions, brush-options, draw-marks, line-marks, draw-grid, shape-head
  components/                 preview-3d, parameter-panel (“Fine-tuning”), export-buttons (save, download, share), download-dialog (name, formats, donation), name-dialog (a cookie's name: saved untitled, renamed in the jar), rule-heading (a line with its word), share-creation, gallery-fan, cookie-bar, cookie-fx (flight, crumbs), button, card, dialog (shared by imprint, account and downloads), account-dialog (opened from the cookie bar), link-field (copy – short when the creation is online, else “Save online”), dev-fixture (dev server only: saves the drawing as a test case), use-browser (what only the browser knows – after hydration), …; styles.ts: classes shared by several
  account/                    the accounts: rules (limits, checks – browser and server), server (passphrase, its key, login cookie), client (login, cookies online and back, short links), devices (the coarse device profiles it was used on), labels (the admin's made-up names for them), prune (deleting idle ones, unlinking their page views), words (passphrase words, de/en)
  drawing.ts                  the drawing as vectors: painting, finding objects, moving/rotating/scaling, erasing
  presets.ts                  a template's outline from its SVG
  content.ts, assets.ts       templates and the gallery's cards from the CMS; the editor gets them through a context
  cache.ts, media.ts          cache tags and their expiry; where uploads are kept
  geometry/
    outline.ts                raster → contour (d3-contour), SVG import as a silhouette
    cutter.ts                 contour + parameters → Manifold (wall, taper, flange plate), puts it all together; also the cookie's icing
    islands.ts                which contour lies inside which (cookie, hole, cookie in the hole …)
    connections.ts            plans what holds the inner blades: flat links and arches
    bridges.ts                builds an arched bridge (height field with fillets)
    rings.ts                  2D helpers for contours
    cutter-worker.ts          runs cutter.ts in a web worker, only the latest job counts
    manifold.ts, mesh.ts      WASM singleton (public/manifold.wasm), Manifold → raw mesh
  export/                     three-mf.ts, stl.ts, download.ts, file-name.ts, server-preview.ts (short links' pictures on the server: headless Chromium, one job at a time)
  cookies/                    the 3D cookies: dough.ts (dough, sizes, sprinkles), kinds.ts (the icon cookies), svg-cookies.ts (traced from SVGs and Lucide icons), shape-cookie.ts (baked from creations), bites.ts (biting them), renderer.ts (one WebGL context for all cookie icons)
  i18n/                       de.ts, en.ts (the texts' seed and shape), index.ts (i18next with the texts from the server – one instance per page, its path decides the language)
  translations/               the Translations global: fields from the keys (tree.ts), seeding (seed.ts), reading for the pages (texts.ts)
  payload.config.ts           Payload: MongoDB, collections, globals, seeding at start
  collections/                templates (SVG uploads), gallery (cards), media (pictures with alt texts), users (admin login), accounts and short-links (visitors' and the admin's), short-link-previews (their pictures, admin only), page-views, actions
  globals/                    site (links, address), legal (imprint & privacy, rich text), translations, analytics (statistics, mail report, own devices)
  legal/                      the legal text's blocks, its rendering on the server, its seed (the text as it stood in the code)
  site-defaults.ts, site-context.ts   links and address before the CMS (seed and fallback); the links in the browser
  fields/                     admin views: analytics/ (overview, visitors, locations, journeys, actions, accounts, range; charts: area, sparkline, ring, bars, account timeline – each with a table view; geo-map (world map), visit-browser (visitor list and profile), journey-overlay (paths diagram, overlays)), visit-matrix (the circles heatmap), account-end (when an account goes), account-devices (its devices), account-name and name-chip (an account's label with its chip; visitors' and accounts' chips), passphrase-field, makerworld-kit, short-links-tools and short-link-client (the admin's short links and their pictures), buttons
  stats/                      statistics: config (what is collected, retention, locale), device classes, sources, languages, location + geoip (country from the IP), country codes and names, visit names (made-up, from the random id), journeys (visits and paths – admin and mail), exclusion, auth, mail, page names, action list with groups and highlights
  analytics.ts                sends page views (with the visit id and step) and actions (sendBeacon) – actions with the visit id, about a creation with its shape's fingerprint and where it came from (link, short link, jar, template, import, drawn)
  seo.ts                      meta texts, link previews, JSON-LD per language
  url-state.ts                state ↔ URL hash
  link-keys.ts                the parameters' letters in a link, older links in today's form
  short-shape.ts              short links: the model for `k=` fetched and put back as `s=` before the page reads its link
  cookie-jar.ts, cookie-flight.ts   the cookie bar's cookies in localStorage (online ones also in the account); a cookie's flight into the bar
  filaments.ts, hash-text.ts  filament colors, stable numbers from texts (same color, same sprinkles everywhere)
  greeting.ts                 the card's link: recipient, sender, message on top of the creation's hash
  units.ts                    mm/inch
scripts/                      prepare.mjs (Pally + manifold.wasm before dev/build), sync-db.sh, sync-media.sh, setup-cron.sh, geoip-download.sh (DB-IP country database), preview-stats-digest.ts (the mail report as a local HTML file)
test/                         tests (Vitest): cutter.test.ts (geometry, embossing), clean.ts (inspects a cutter in slices), shapes.ts, fixtures/ (drawn shapes), url-state.test.ts (link format)
```

File names are kebab-case (enforced by a Biome rule). Code comments and this README are in English.

### Styling

[Tailwind CSS](https://tailwindcss.com) v4, configured in CSS (`src/index.css`, no config file). The design's tokens are the theme – `bg-page`, `text-ink`, `text-small`, `ease-spring` …; colors are overridden where the page changes (dark mode, the `paper` utility on the drawing area, the card page's favorite color), so the utilities follow along. Components carry their utilities in `className`; what several share sits in a component (`Button` with its kinds, `Card`, `Field`) or in `components/styles.ts`. Elements' defaults (buttons, focus ring, range inputs) are base styles written with `@apply`. Tailwind styles the site only – the admin keeps Payload's own styles (`custom.scss`).

### Templates, gallery and media

Templates and the gallery live in the admin (**Templates**, **Gallery**), in the order of their lists (drag & drop); pictures in **Media**. The files are in the `media` volume on the server, locally in `media/` (ignored).

- **Templates:** an SVG each, filled or drawn as a line – its outline is inserted. With a name in German and English (locale switch at the top); it is shown on hover and read out (“Insert Star”).
- **Gallery:** cards for the fan between editor and footer, each like the share picture – its color (one of Site's card colors), the cutter on the card, its name; five are drawn at random on every load. Above the list, **Build a card from a link**: paste a creation's link, pick name and color, and the cutter is built and rendered from above right in the admin – the picture goes to Media, the card to the gallery. A card can also take any picture from Media (one on a white ground takes the card's tint).
- **Media:** all pictures, each with its alt text (both languages). Each gets a 600 × 489 WebP – the shape of the cutter's place on the card – for the fan.

The 3D cookies take their colors from **Site → Cookies**: the dough (its specks and sheen follow it) and the chocolate (the chips, and in its shade the chocolate dough). Their sprinkles are the card colors and white; one too close to what it lies on – the icing, or the dough – turns a little lighter or darker, white gives way to another color (`src/cookies/dough.ts`).

Saving or deleting shows on the site right away (cache tags, see `src/cache.ts`).

### Font

Pally (Indian Type Foundry, [ITF Free Font License](https://www.fontshare.com)) is self-hosted. The licence allows that for your own website but forbids redistribution, so the file is **not** in the (public) repo: `scripts/prepare.mjs` downloads it into `public/fonts/` (ignored) before `pnpm dev` and `pnpm build` – and copies manifold's WebAssembly to `public/manifold.wasm` (ignored as well, always the installed version). If that fails, the page runs with the system font. The app only renders once the font is there (at most 1.5 s), so it does not visibly jump.

### Link format

`#n=<name>&<letter>=<value>&s=<drawing>`. Parameters go by a letter each (`z` size, `h` blade height, `w` wall, `e` edge, `p` taper, `l` flange width, `d` flange height, `g` closing gaps, `i` inner shapes, `b` bridge width, `x` mirror, `r` embossing; `link-keys.ts`) and are only included when they differ from the defaults; older links that spell them out (`bladeHeight=15`) are still read, and cookies saved from them still match. The drawing itself is stored, so it looks just the same after opening: per stroke the smoothed pen points and the stroke width (erasers with a negative width) and, after an SVG import, its silhouette as an area. Strokes are simplified depending on their width (Douglas-Peucker, 1.5–4 px), rounded to 2 px and encoded as chained ZigZag varint deltas; the whole thing is deflate-compressed and base64url-encoded. The first varint is the format version (currently 3; 4 when something is embossed – then a pen stroke's width is written doubled, its lowest bit the ink, so links without embossing stay byte for byte as before); versions 1 (contour only) and 2 are still read. Shared links have no language path, so recipients land in their own language. A greeting card is the same link under `/<language>/card` – the sender's language, like the message – plus `&t=<recipient>&f=<sender>&m=<message>` (older links with `to=`/`from=` are still read); `/card` alone (older links) follows the browser. Older links with a trailing slash (`/de/card/#…`) are redirected; the hash survives. The hash is never sent to the server.

A short link has `k=<code>` in place of `s=<drawing>` – seven letters and digits standing for the model of a cookie put online, or of a MakerWorld kit's cutter; everything else stays in the link as it was. Opened, the page fetches the model (`/next/shape/<code>`, never cached: switched to a new version, a short link shows it at once) and turns the address back into the full link (`history.replaceState`) before reading it, so whoever got it keeps a link that works even once the short link is gone. A dead code shows a message instead of the cutter.

### Bambu Studio

When opening a 3MF, Bambu Studio reports “The 3mf file has invalid config, load geometry data only”. That happens with every 3MF not made by Bambu Studio itself (Fusion 360 too). The geometry is still loaded completely. Via *File → Import* the message does not appear.

## License

The source code is public so it can be read – to show how the site works and that it keeps its privacy promises. It is **not open source**: all rights reserved. Hosting or running it yourself, copying or reusing it (or parts of it), redistributing it or using it commercially needs written permission. See [LICENSE](LICENSE).

## Planned

- Link previews for short links: the code would have to move from the hash into the path, so the server sees which creation to show.
- An API you send an SVG to and get the finished cutter back from (with API tokens and a database).
- “Get it printed”: hand the finished cutter straight to a print service (e.g. Craftcloud or Treatstock) to choose material and shop and order there.

Details in the roadmap in [projects.md](projects.md).

## Development

```bash
pnpm install
cp .env.example .env                              # then fill in PAYLOAD_SECRET (openssl rand -hex 32)
make up-db                                        # local MongoDB on 27018 (make down-db stops it)
pnpm geoip:download                               # optional: the country database for the statistics (→ geoip/)
pnpm dev          # http://localhost:3000, admin at /admin
pnpm lint         # Biome (format + lint)
pnpm typecheck    # Next's route types + TypeScript
pnpm test         # geometry tests (Vitest); “Test case” in the dev server adds the drawing on screen to test/fixtures/
pnpm build        # → .next/ (standalone)
```

The first admin comes from `PAYLOAD_ADMIN_EMAIL`/`PAYLOAD_ADMIN_PASSWORD` in `.env` (created at start while there is no user). After changing collections or globals: `pnpm generate:types`; after adding admin components: `pnpm generate:importmap`.

`pnpm payload:sync` copies production to the local setup (over SSH – the host alias from `SYNC_REMOTE` in `.env`): `payload:media:sync` the uploads into `media/` (rsync, only what changed), `payload:db:sync` the database – `mongodump` into a temp file, checked, then `mongorestore --drop` – and finally `payload:db:revalidate`, so the running dev server drops its cached content (with `REVALIDATE_SECRET` from `.env`).

### Statistics

In the admin under **Analytics**: page views and actions over a time range (today, yesterday, 3/7/30/90 days, since the last report) with the same span before for comparison. **Everything narrows down:** a click on a row – a source, a device class or profile, a country, a language, logged in or not, an account, a cutter – becomes a filter in the sidebar (under the range, each with ×, “Clear all”), and every section then counts only the visits that match all filters, with their page views and actions (`fields/analytics/filters.ts`; `useAnalytics()` hands out the narrowed data, `raw` the whole for deleting). What is collected is switched in `src/stats/config.ts` (`TRACKING`: country and language and visits on, campaigns and time on page off; 90 days, de-DE, Europe/Berlin). Every chart has a table view; colors from one checked palette (`.stats-viz` in `custom.scss`), charts in `fields/analytics/charts.tsx`.

- **Overview:** tiles in full rows of three (one column on phones) – Visitors, Page views and the highlights from `stats/actions.ts` (downloads, cards created) with their course; Most viewed page, Top source and Pages per visitor (“x % left after one page”) with a meter. Page views per hour or day as an area chart against the period before – a click narrows every section down to that hour or day; the tiles' sparklines with the period before in grey, level at their bottom. **When people come** (weekday × three-hour blocks, each with its count; a click names its weekday and hours – on phones too) and **From visit to cutter** (visited → worked on a cutter → kept → downloaded → shared, by visit; `fields/analytics/insights.tsx`). Deleting by range or everything – always every row of the range, filtered or not.
- **Cutters:** which cutters are opened, downloaded, kept and shared – someone's own drawings and the short links – by the fingerprint of their shape (`stats/fingerprint.ts`: 12 hex digits of SHA-256 over the link's `s`, never the shape), counted by visit; short links (and gallery cards, by their link) by name and picture (`knownCutters` in `data.ts`), someone's own drawing as “Drawing #a3f2”, those seen once only counted. A template downloaded as it is counts as an own drawing. A row opens its profile, the funnel at its end filters. In a narrow card (phones) the numbers go on a line below the name – a container query in `custom.scss` (`.stats-viz__cutters`).
- **Visitors:** pages and devices as rings, sources with their logos (Simple Icons, bundled – no favicon fetched; `fields/analytics/source-icons.tsx`; Teams and Slack, without one there, a chat bubble) – grouped by `sourceOf` in `stats/device-class.ts`: a site with all its subdomains (old.reddit.com is Reddit), Google and Pinterest in every country, Android apps by their package (`android-app://com.reddit.frontpage` is Reddit), Teams in the browser and the app; rows stored before a site got its group count with it (`sourceGroup`, applied on loading in the admin and the mail report), and the **device profiles** (class · system · browser – the browser's version is kept, not told apart: `deviceProfile` in `stats/visit-matrix.ts`; accounts' devices likewise) with how many of their views were logged in, tagged with how many accounts were used on each (a total). Below, the **visitor list** by day under made-up names (“Quiet Otter”, from the random visit id, `stats/visit-name.ts`, on a round blue chip) – a visit made logged in goes by its **account** instead: the account's label on a rounded square in the account color (`--viz-account` in `custom.scss`, magenta, checked in light and dark) and “Account” beside it; not logged in, it is an anonymous visitor, whatever its device. Each row also shows its trail (“◇ Heart · ✎ Drew · ⬇ 3MF”), and **Logged in** filters by logged in or not (which account: the list itself). A click opens a profile: the account (or “Anonymous”), device, system, browser, source, language, cutters, what it kept, its time, the country on a small map and the path step by step with what was done on each page – for an account also the visit's own name, on how many pages it was logged in (pages marked where that changed on the way) and **Open account →** to it in the admin (arrow keys walk the list). The mail report names logged-in visitors by their account too.
- **Locations:** the world shaded by page views per country (`fields/analytics/geo-map.tsx`, `world-atlas`), the countries as a list with flags, pages × countries, the browsers' languages. A click on a country – on the map or in the list – or a language filters everything by it. Only the country is known: the DB-IP country database has no region or city, so there are none to show.
- **Journeys:** the paths diagram – a column per step, the bands as wide as the way was taken (“Open large” as an overlay). Each page load is a visit of its own (no storage), and the editor and the card are separate pages – so most visits have one page and the diagram stays small.
- **Actions** grouped as in `stats/actions.ts`, against before, by page, and **Templates** – which ones are inserted, by visit (by device: the Devices ring in Visitors filters them); **Accounts** as totals, when they go and on which device classes they were used (accounts per class – no account listed).
- **Countries (GeoIP):** `/next/track` looks the IP up in a local DB-IP “IP to Country Lite” database (CC BY 4.0, `stats/geoip.ts` with `maxmind`) and keeps only the country code – the IP is never stored. The Docker image fetches the database on every build (`scripts/geoip-download.sh`, `GEOIP_DB`); locally `pnpm geoip:download` and `GEOIP_DB=./geoip/dbip-country-lite.mmdb` in `.env` (requests from localhost have no country anyway). Without the database countries stay empty and everything else works.

- **Own devices:** in the sidebar “Don't count this device” – once per device, logged in; afterwards it is not counted even logged out. Logged-in admins are never counted.
- **Contact form:** in the imprint (dialog) – mailed to `MAIL_CONTACT_RECIPIENT` via Resend, nothing stored; a honeypot and a rate limit (5 per 10 minutes and IP, in memory only) against abuse.
- **Mail report:** in the sidebar daily, weekly or monthly (off by default), “Send the report now” to try it. In German, it shows the same as the admin: tiles as in Overview (Besucher, Seitenaufrufe, Downloads, Karten erstellt; Meistbesuchte Seite, Top-Quelle, Seiten pro Besucher), the page views as an area chart against the period before, **Vom Besuch zum Ausstecher** (the funnel: visited, worked on a cutter, kept, downloaded, shared – each with its share of the step before; `funnelOf` in `stats/funnel.ts`, shared with the admin) beside **Vorlagen** (which templates were inserted, by visits), **Ausstecher** (the cutters opened and downloaded most, by visit, as in the admin's Cutters – short links and gallery cards with their picture, embedded as an inline PNG since short link previews are the admin's only; someone's own drawings as “Zeichnung #a3f2”, those seen once only counted; `stats-digest/cutters.ts`), actions, devices as a ring and sources, Seiten × Besucher as circles, **Letzte Besucher** (the latest ten with country, device, what they did and their path – an account one row for all its visits, as in the admin), **Woher die Besucher kommen** (the world map, countries and languages) and **Wege durch die Seite** (the paths diagram, a narrower one on phones) – or the entry pages where no visit had two pages. Pictures are drawn with `next/og` (`stats-digest/chart-image.tsx`, `journey-images.tsx`) and sent inline through Resend's `content_id`; where a picture fails, columns and bars in plain HTML. `pnpm payload run scripts/preview-stats-digest.ts` writes it to `preview/` (git-ignored) to look at. Needs the secrets `CRON_SECRET`, `RESEND_API_KEY`, `MAIL_FROM` and `MAIL_STATS_RECIPIENT`; the cron job is installed by every deploy. The route also prunes rows older than 90 days.
- **Statistics archive:** the page views kept beyond the 90 days. Before pruning, every 90 days, the cron writes the views since the last file into a CSV (`stats/archive.ts`, the first one on its first run) – anonymous: no visit id, no account, the time rounded to the hour (Berlin time); columns hour, path, source, device, os, browser, country, language, step. Kept in the **Statistics archive** collection (Settings, admin only, on the media volume – `pnpm payload:media:sync` brings them along) and sent as an attachment to `MAIL_STATS_RECIPIENT` (above 25 MB the mail only links it). A missed run is made up the next day, the file reaching back to the last one's end. The privacy policy says so (Seeds → Replace).

### Accounts

Two roles: the admin's **Users** (Payload's own login) and visitors' **Accounts** on the site. For visitors an account is where their online cookies are kept: it comes with the first cookie put online (in the cookie bar, or “Short link? Save online” under the share link), and “Log in” in the bar fetches the online cookies on another device – the closed jar stays even when empty for that.

- **Passphrase:** three words in the visitor's language, one to three of them with a number from 1 to 99 – `kuh7-traktor-waffel21` (`src/account/words.ts`, about 40 bits), made by the server and shown once. The database keeps only `scrypt(passphrase)` peppered with `PAYLOAD_SECRET` – **changing that secret makes every passphrase useless and logs everyone out**. Upper case, spaces or commas don't matter when typing it, nor whether a number sticks to its word. The browser it was made or typed in keeps it (localStorage, never sent anywhere) – “Show passphrase” in the account; logging out or deleting forgets it there, a login that ran out keeps it and fills it in. There is no recovery beyond that: nothing links an account to a person, so a lost passphrase is lost (Art. 11 GDPR – said in the privacy text); the account goes like any unvisited one.
- **Login:** a signed httpOnly cookie `ccm-account` with the account's id, for 180 days like the account itself, renewed on every visit. A visit takes the account's online cookies as they are (one taken offline or eaten elsewhere goes here too); the offline cookies stay. Logging out takes the online cookies off that browser (it may be someone else's device); deleting the account keeps them there, offline.
- **Short links:** one per model and account, made when a cookie goes online (`POST /next/account/links` with the cookie), gone when it is taken offline or eaten (`DELETE`, unless another online cookie has the same model) or with the account. A renamed online cookie (`PATCH`) changes only the account's entry – the short link keeps the model. A link is short when its model belongs to an online cookie – the creation's, the card's.
- **The admin's short links:** without an account, kept until deleted under **Short links**, one per model – only the drawing (`s`) counts, so the editor's link, a card's (its greeting left out) and a short link's code of one drawing are the same short link (`creationHashOf`, `adminShortLinkFor` in `collections/short-links.ts`, `POST /api/short-links/kit`); the creation kept as given last (name, size …). A MakerWorld kit's cutter (admin → MakerWorld) is a short link picked from the list or a link pasted; saving the kit makes each cutter's short link where it has none, named after kit and cutter (“Halloween – Pumpkin”) – several kits may share one – and the page then draws the pictures still missing (`fields/kit-previews.tsx`, beside Save); “Download kit” names it after the kit downloaded, draws its picture if it has none and puts it into the kit's texts. Above the list, **Make short link** makes one from a creation's link or a short link's code (a visitor's too – then as their online cookie has it). Ticked in the list, short links become a new kit, first under MakerWorld (**Make a MakerWorld set**, `POST /api/short-links/set`) – one ticked, a kit of one cutter. Short links live in the database they were made in: a kit downloaded from a local admin links there (it says so) – for MakerWorld, download it on the site.
- **Previews:** a picture of the cutter per short link, the list's first column. Every picture is drawn on the server – a new short link's (a visitor's, a kit's, the admin's) as soon as it is made or switched to a new version: a headless Chromium (Alpine package, WebGL in software) opens the site's own render page and builds the cutter there exactly as the browser does (`export/server-preview.ts`) – in the background, one at a time, Chromium closed after each. A short link's page has **Create preview**, or **Render preview again** to replace the picture it has (drawn on the server, the old one goes, the page reloads). The Seeds page redraws them one after another, the same way as **Render preview again** (**Short link previews**: **Render all**, or **Only missing**). Kept in their own upload collection (`short-link-previews`, `media/short-link-previews/`), readable by the admin only – unlike Media, never public; a new one replaces the old, and it goes with its short link or when a visitor switches the link to a new version. The privacy text says so.
- **What an account keeps:** its online cookies (at most 30, like the jar) with their short links' models, and the **devices** it was made, logged into or visited on – only as coarse as the statistics name them (class, system and browser with their major versions, `stats/device-class.ts`) and the day last seen, one entry per profile, the 10 seen last (`src/account/devices.ts`; written at most once a day per profile), and the admin's **label** – made up when it is made, like the visitors' names but with animals of their own (“Brave Albatross”, `account/labels.ts`, `accountName` in `stats/visit-name.ts`), so it never equals a visit's; older accounts get one at their next visit or from the daily cron; never sent to the site. When it agreed – as it was made or at a login since; both say that doing so is the consent (`statsConsentAt`) – the page views made logged in point to it (`account` on a page view – unlinked when it goes, whichever way: `afterDelete` in `collections/accounts.ts`, and the cron unlinks views of accounts gone meanwhile). Nothing else: no name, no email, no IP, no user agent, no device identifier.
- **Going:** deleted with its short links after 180 days without a visit, after 30 with nothing online (no cookie, no short link); every visit and login starts both afresh – daily by `/next/cron/accounts` (cron job from `scripts/setup-cron.sh`, with `CRON_SECRET`) – or by the visitor (“Delete account”), or in the admin under **Accounts**, which shows when each was made and last visited, how many cookies it keeps online, its **Devices** (read-only) and when it goes (**Deleted in**, a green, yellow or red dot – under 30, under 7 days left). There the **Label** – its name, also in Analytics, with its chip in the account color – helps to find it again and can be changed (search above the list, or **find an account by its passphrase** – its key computed, nothing kept), **Last login** shows the last login with the passphrase, and **Keep forever** exempts it from the automatic deletion – for your own accounts, say. Only a kept account has a **Passphrase** field: locked like a slug, a click on **Copy** copies it, **Generate new** makes a fresh one, kept with it to look up; the old one stops working, and unkept it is deleted again – no other account ever has its passphrase stored. Label and keeping are the only things to change there; the privacy text mentions all of it.
- **Against abuse:** rate limits in memory per IP – 5 new accounts an hour, 10 logins in 10 minutes (and 1,000 an hour altogether), 60 cookies online an hour, 120 models fetched a minute; changes only from the site's own pages (Origin check, SameSite cookie).

### Imprint, privacy and links

- **Site:** the links (mxwr.de in the footer and on the card, MakerWorld, PayPal, GitHub) and the address – in one place.
- **Imprint & privacy:** the dialog behind “Imprint & privacy” as rich text, German and English – imprint, privacy, rights (software, design and the example cutters reserved; what visitors draw is theirs) and the project. The editor has what the dialog draws – big headings (h2) for the parts, small ones (h3) for the sections, paragraphs, bold, italic, lists, links – and looks like it (Pally, the same sizes). Its own blocks:
  - **Address** – the address from Site, shown where the block sits (twice in the imprint, kept once).
  - **Contact form** – the real form (`/next/contact`).
  - **Site link** (inline) – linked words in a sentence pointing to one of Site's links (“GitHub”, “PayPal”).
  - **Last updated** (inline) – the date the text was last saved, in the reader's language.

  Around the text, outside the rich text, the dialog always shows the app's version on top – the day it was built (`2026.11.29`) – and at the bottom when the text was last edited.

The admin's **Seeds** page fills both with what stands in the code (Fill), or sets them back to it (Replace…); until then – and without a database – the page shows exactly that.

### Interface texts

In the admin under **Translations**, German and English (locale switch at the top). The fields come from the keys in `src/i18n/de.ts`: a new key is a new field right away, the site shows its text from the code; **Seeds → Translations** writes it into the CMS and deletes keys the code no longer has. What is changed in the admin is never overwritten. Saving shows the texts on the site right away.

## Deployment

Work happens on `development`. Roll out with:

```bash
make deploy   # lint, test, build – then pushes development, merges into main, pushes main, back to development, updatecheck
```

Before anything is pushed, `make deploy` runs the pipeline's checks and the production build locally (`make check` = `make lint`, `make test`, `make build`) – a failure stops it minutes before the pipeline would. At the end `make updatecheck` lists newer Next/React/Payload/Node versions and `pnpm audit` advisories for this repo (`scripts/updatecheck.mjs`, read-only). It only warns.

`make update` (`scripts/update.mjs`; clean tree, on `development`) brings this repo up to date: it raises the versions `make updatecheck` lists, patches the `pnpm audit` modules, regenerates the Payload import map and types when Payload changed, and runs `make check` afterwards. Committing and deploying stay manual.

A push to `main` → GitHub Actions ([`deploy.yml`](.github/workflows/deploy.yml)):

1. **verify:** Biome + TypeScript + geometry tests
2. **build:** Docker image (Next.js standalone, see [`Dockerfile`](Dockerfile); fetches the DB-IP country database for the statistics fresh each time; Chromium for the short links' pictures) → `ghcr.io/yogspace/ccm`
3. **deploy:** via SSH to the Hetzner server, `/opt/apps/ccm`: writes `.env` from the secrets (stops if the essential ones are missing), `docker compose pull && up -d --remove-orphans`, then installs the cron jobs – mail report and account pruning (`scripts/setup-cron.sh`, idempotent)

Two services (see [`docker-compose.yml`](docker-compose.yml)): `ccm` speaks plain HTTP on `:3000`, keeps the uploads in the `media` volume and is attached to the external Docker network `web` – HTTPS and domain routing are handled by the central proxy stack (repo `proxy`, `/opt/apps/proxy`). `mongo` only lives in the internal network, its data in the `mongo_data` volume; pinned to 8.2.9 with shadow stacks off (see the comment there).

### Secrets (Settings → Secrets → Actions)

| Secret | Value |
|---|---|
| `HETZNER_HOST` | server IP |
| `HETZNER_USER` | SSH user |
| `HETZNER_SSH_KEY` | private SSH key |
| `NEXT_PUBLIC_SERVER_URL` | `https://ccm.mxwr.de` |
| `PAYLOAD_SECRET` | `openssl rand -hex 32` – also keys the account passphrases: changing it locks every visitor out of their account |
| `CRON_SECRET` | `openssl rand -hex 32` (mail report, account pruning) |
| `RESEND_API_KEY` | Resend API key (contact form, mail report) |
| `MAIL_FROM` | sender on a domain verified at Resend |
| `MAIL_CONTACT_RECIPIENT` | who gets the contact form's messages |
| `MAIL_STATS_RECIPIENT` | who gets the mail report |

The three `HETZNER_*` with the same values as for the other apps on the server. The rest is written to `/opt/apps/ccm/.env` on every deploy (see [`.env.example`](.env.example)) – change a value here, then deploy; edits to the file on the server don't last. Without `NEXT_PUBLIC_SERVER_URL` or `PAYLOAD_SECRET` the deploy stops and the running version stays.

### Server, once

```bash
sudo mkdir -p /opt/apps/ccm && sudo chown deploy: /opt/apps/ccm
git clone <repo-url> /opt/apps/ccm
```

The `.env` comes with the first deploy (secrets above). For the very first admin add `PAYLOAD_ADMIN_EMAIL`/`PAYLOAD_ADMIN_PASSWORD` to it by hand once and restart – the next deploy drops them again.

Prerequisite: the `web` network and the proxy stack are running (see repo `proxy`).

test pipeline
