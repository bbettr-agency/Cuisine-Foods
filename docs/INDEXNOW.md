# IndexNow

IndexNow tells Bing (and Yandex, Naver, Seznam, Yep, Amazon) straight away when a public
page is added, changed or removed. Google does not use it.

## Pieces

| File | Purpose |
|---|---|
| `public/<key>.txt` | Ownership proof. Must stay reachable at `https://cuisinefoods.co.za/<key>.txt`. |
| `indexnow.config.json` | Host, key, endpoint, sitemap address, excluded path prefixes. |
| `config/last-modified.json` | One verified date per page. Also feeds the sitemap's `<lastmod>`. |
| `scripts/indexnow.mjs` | The submitter. No dependencies. |
| `.github/workflows/indexnow.yml` | Runs the submitter after each successful Production deployment. |

## How a page gets submitted

1. Change a page's content and, in the same commit, set its date in `config/last-modified.json`
   (add a line for a new page; delete the line for a removed page).
2. Merge to `main`. Vercel deploys and reports success to GitHub.
3. The workflow compares `config/last-modified.json` with the previous production deployment
   and submits only the pages whose date changed, were added, or were removed.

A deployment that touches no dates submits nothing. Pages are only sent if they are in the
live sitemap, so funnels (`/quote…`), `/thank-you`, API routes, noindex pages, previews and
`*.vercel.app` addresses are never submitted.

## Manual use

```bash
node scripts/indexnow.mjs --since <previous-sha> --dry-run
```

```bash
node scripts/indexnow.mjs --all
```

`--all` resubmits the whole sitemap. Use it only for first setup or after changing the key.

## Limits

- Dates are whole days: a second change to the same page on the same day is not resubmitted.
- A 200 or 202 from IndexNow means "received", not "indexed".
- The script never fails a deployment; read the workflow log to see what was sent.

## Reusing in another project

Copy `scripts/indexnow.mjs` and `.github/workflows/indexnow.yml` unchanged, create a new key
file in `public/`, and write that project's `indexnow.config.json`.
