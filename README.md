# Julep Aviation website

Static site for Julep Aviation, a private aircraft hangar at San Marcos Regional Airport (KHYI).
Every push to `main` rebuilds, checks and publishes the site through GitHub Actions.

## This is a preview

`site.json` has `"mode": "preview"`. In that mode every page carries `noindex`, so search engines leave it out and it doesn't compete with the current site.

**To remove `noindex`:** change `"mode": "preview"` to `"mode": "live"` in `site.json` and commit. That one change removes `noindex` (the 404 page keeps it) and points canonical links, share tags, structured data, `robots.txt` and `sitemap.xml` at `liveUrl`. Do it as part of the domain switch below, not before.

## Adding facts

Edit `site.json` (the pencil icon on GitHub works). Anything left as `""` stays off the site.

| Setting | Where it shows |
| --- | --- |
| `facts.openSpots`, `largestAircraft`, `doorClearHeight`, `leaseRange`, `moveIn`, `fuelPolicy` | "What's open now" on the availability page |
| `email`, `hours` | Contact page |
| `hoursForGoogle` | Structured data only, in the form `Mo-Fr 09:00-17:00` |
| `formEndpoint` | Turns on the inquiry form on the contact page. Use the address your form service gives you |
| `googleAnalyticsId` | Google Analytics, in live mode only |

Page text is in `pages/`. Photo descriptions are in `photos.json`. Runway data is near the top of `build.mjs`.

## Working on it locally

Needs Node 20 or later and no packages.

```bash
node build.mjs && node check.mjs
```

```bash
node scripts/serve.mjs
```

`scripts/make-images.sh <folder>` rebuilds the web photos from originals with the same file names.

## Moving www.julepaviation.com here

1. Fill in the facts and read every page.
2. A day ahead, lower the TTL on the domain's `A` and `www` records.
3. In your GitHub account settings, under Pages, verify the domain. It adds one TXT record and stops others from claiming the domain.
4. Set `"mode": "live"` in `site.json` and wait for the publish run to finish.
5. In this repository's Settings > Pages, set the custom domain to `www.julepaviation.com`.
6. In DNS, change only these records:
   - `A` for `@`: replace the current value with `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`
   - `CNAME` for `www`: `jesseclay.github.io`
   - Leave every `MX` and `TXT` record alone. Email and Google verification depend on them.
7. When the DNS check passes, tick Enforce HTTPS. It can take up to 24 hours to become available.
8. Check that `https://julepaviation.com` lands on `https://www.julepaviation.com`, that the pages load and that the page source has no `noindex`.
9. Submit `https://www.julepaviation.com/sitemap.xml` in Google Search Console.
10. Keep the old site account until the new one has run cleanly for a couple of weeks.
