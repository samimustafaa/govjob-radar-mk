# GovJob Radar MK

Never miss a government job announcement again.

A frontend-only monitor for public employment announcements in North Macedonia.
It runs entirely in the browser: no server, no account, no external database.
The Agency for Administration (`aa.mk`, `prijava.aa.mk`) has the highest
priority, followed by ministries, government agencies, public companies,
public universities and all 80 municipalities.

## Run it

```sh
npm install
npm run dev        # http://localhost:3001
npm run build      # static files in dist/
npm run typecheck
```

The app is a single-page React + TypeScript + Vite app. Any static host works;
SPA routes need a rewrite to `index.html`.

## What it really does

- **Real scanning, real limits.** Each source is fetched with `fetch()` from
  this browser. Many government sites send no `Access-Control-Allow-Origin`
  header, so the browser refuses to read them. Those sources are marked
  **CORS BLOCKED** with the exact reason, an official link and an *Open source*
  button. They are not counted as scanned and no job is invented.
  A `no-cors` probe distinguishes "the site answered but blocked CORS" from
  "the request did not reach the site".
- **Honest count.** *Websites scanned* counts only sources this browser has
  actually requested. It starts at 0 and grows after a real scan or test. The
  hint under it shows how many sources the browser may request. A capture with
  the bookmarklet adds a job but does not make the source look scanned.
- **Capture bookmarklet.** Some official sites block CORS, so the browser
  cannot read them automatically. **Settings** and each source in
  **Institutions** offer a bookmarklet. Open the advertisement on the official
  page, then click the bookmarklet. It reads that page in your browser, opens
  the app in a small window and saves the announcement as a tracked job. The
  page text goes to the app with `postMessage`; nothing is uploaded. The
  bookmarklet does not bypass the block: it only saves a page you opened
  yourself.
- **Adapters per site.** `src/lib/adapters.ts` reads RSS/Atom feeds, JSON
  feeds, XML sitemaps and plain HTML. Auto mode inspects the response, and the
  HTML adapter follows real links whose own text or URL speaks about
  employment. Homepage news feeds are filtered hard, so ordinary news and
  public procurement tenders do not become vacancies.
- **Three languages.** `src/lib/keywords.ts` normalises Cyrillic and Latin
  text, drops diacritics, folds look-alike letters and matches word beginnings
  so Macedonian, Latin-Macedonian, Albanian and English phrases match with
  different endings.
- **Classification.** New public job, internal, internship, temporary,
  permanent, correction, deadline extension, cancelled, candidate results and
  other. Internal advertisements stay in their own view and are never shown as
  ordinary public vacancies. A correction or extension updates the matching
  announcement instead of creating a second one.
- **Extraction.** Deadline (Europe/Skopje), municipality, number of vacancies,
  education, experience, languages, salary and contact details are pulled from
  the page text. Every missing field shows "Not specified"; nothing is guessed.
- **PDF.** PDF.js runs locally (loaded on demand) to read text from public PDFs.
  Optional Tesseract.js OCR for scanned documents loads from a CDN only when
  you press *Read PDF text (local OCR)*; the document is never uploaded.
- **Monitoring.** Start, pause, resume, scan now, per-source test and scan.
  Priority 1 every 2.5 min, P2 every 5, P3 every 10, P4/P5 every 15, three
  requests at a time. Scheduling stops as soon as the page closes; the app says
  so. Background monitoring is not claimed.
- **Notifications.** Notification API + service worker. Enable, test, choose
  language (SQ/MK/EN), optional sound, dedupe per announcement, history saved.
  Notifications work while the app is open and permitted. Without a server they
  cannot arrive after the app is fully closed, and the interface states that.
- **PWA.** `public/manifest.json`, icons and `public/sw.js` cache the app shell.
  Install from the browser menu; on iOS use *Add to Home Screen*.
- **Storage.** IndexedDB holds jobs, sources, scan history, notifications, saved
  jobs and source state. LocalStorage holds language, theme and preferences.
  Export/import JSON, CSV of saved jobs, and a full local reset.

## Source registry

`src/lib/sources.ts` lists 151 sources:

| Priority | Contents |
| --- | --- |
| 1 | AA home, `prijava.aa.mk` active advertisements, AA corrections, AA internal, Employment Agency (2 portals), Kariera (secondary aggregator) |
| 2 | Government and all listed ministries |
| 3 | 26 government institutions and agencies |
| 4 | 9 public companies |
| 5 | City of Skopje, 80 municipalities, public universities and cultural institutions |

Domains were checked against the institutions' sites before being marked
official. Where an official municipal domain could not be confirmed, the entry
is kept **without** a domain, is marked unverified and is *not monitored* until
you add the checked official domain in **Institutions**. Users can add their own
`.gov.mk` / `.mk` sources, edit any source, change its priority, adapter,
employment page or disable it.

Kariera.mk is labelled **secondary aggregator**; every advertisement links to the
original institution.

## Layout

```
src/
  lib/         db, sources, keywords, extraction, adapters, engine, pdf,
               notifications, deadlines, i18n, app state
  components/  UI kit, layout, job card and detail dialog, bookmarklet, toasts
  pages/       Dashboard, job lists, Institutions, Monitoring,
               Notifications, Settings
public/        manifest, service worker, icons
scripts/       icon generator (pure Node, no image library)
```

## Known limits

- A browser cannot read a site that forbids CORS. Expect most `.gov.mk` sources
  to be blocked; the app reports that honestly instead of faking results. Use
  the capture bookmarklet to save an announcement from a blocked site by hand.
- The bookmarklet needs a desktop browser with a bookmarks bar (or a browser
  that accepts a pasted `javascript:` bookmark). It is a normal bookmarklet:
  some sites may refuse to run it because of their own security policy.
- No notifications after the app is closed, because there is no push server.
- OCR quality depends on the scanned document; treated PDFs with a text layer
  are read by PDF.js directly.
- Detection is keyword-based and local. It can miss an announcement whose title
  never mentions employment, and the app never invents data to fill a gap.
