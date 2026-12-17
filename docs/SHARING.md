# Link previews and favicon

The landing page includes a search description, Open Graph and Twitter card text, a scalable die emblem, 16 × 16 and 32 × 32 PNG favicon fallbacks, and a 180 × 180 Apple touch icon. The 1200 × 630 JPEG card uses the game's opening lettering, fox-and-raven artwork, and existing typefaces.

Set `PUBLIC_SITE_ORIGIN` to the final public HTTP or HTTPS origin when running `npm run build`. Supply the scheme and hostname and, if applicable, the port. Leave out paths, credentials, queries and fragments. The build uses this value for the canonical landing page and the absolute share image URL. Local builds without it omit URL-bearing sharing tags. No public host is assumed.

Deploy the built `dist` directory with `share.jpg` available at the root and accessible without sign-in. Link previews can remain cached by the receiving service after you update the image or text.

To regenerate the card and touch icon after changing the opening artwork or the SVG emblem, install Playwright Chromium with `npx playwright install chromium` and run `node scripts/share-assets.mjs`. No external image or font requests are made during rendering.
