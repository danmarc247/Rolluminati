# Link previews and favicon

The landing page includes a search description, Open Graph and Twitter card text, a scalable die emblem, 16 × 16 and 32 × 32 PNG favicon fallbacks, and a 180 × 180 Apple touch icon. The 1200 × 630 JPEG card uses the game's opening lettering, fox-and-raven artwork, and existing typefaces.

Set `PUBLIC_SITE_ORIGIN` to the final public HTTP or HTTPS origin when running `npm run build`. Supply the scheme and hostname and, if applicable, the port. Leave out paths, credentials, queries and fragments. The build uses this value for the canonical landing page and the absolute share image URL. Local builds without it omit URL-bearing sharing tags. No public host is assumed.

Deploy the built `dist` directory with `share.jpg` available at the root and accessible without sign-in. Link previews can remain cached by the receiving service after you update the image or text.

To regenerate the card and touch icon after changing the opening artwork or the SVG emblem, install Playwright Chromium with `npx playwright install chromium` and run `node scripts/share-assets.mjs`. No external image or font requests are made during rendering.

## GitHub Pages

[Play the solo edition](https://danmarc247.github.io/Rolluminati/) · [Release history](https://github.com/danmarc247/Rolluminati/actions/workflows/pages.yml)

Each push to `main` publishes a release. Increment `buildNumber` in `src/build.ts` before pushing. The workflow compares it with the previous tip, runs the test suite, builds the static edition and uploads only `dist`. A failed validation prevents publication. A transient failure can be retried on the same commit from Actions. Check `build.json` under the site directory and the number in Settings after publication.

For a local rehearsal, run the following from the repository root.

```sh
PAGES_BASE=/Rolluminati/ PUBLIC_SITE_ORIGIN=https://danmarc247.github.io VITE_STATIC_PAGES=true npm run build -- --outDir .cache/pages/Rolluminati
python3 -m http.server 5255 --bind 127.0.0.1 --directory .cache/pages
```

Run `node scripts/check-pages.mjs http://127.0.0.1:5255/Rolluminati/` in a second terminal with Playwright Chromium installed. Omit the URL to check the published game. The static edition explains the room requirement in Private duel. The normal root build retains the WebSocket server integration. See [private rooms](MULTIPLAYER.md).
