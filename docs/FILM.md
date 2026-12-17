# Portrait preview recorder

The recorder uses Playwright Chromium and FFmpeg to make a portrait MP4 with the game's actual audio. It starts in a fresh browser context with reduced motion off. The sequence opens on the night cover, waits two seconds, changes to day, holds the reveal for five seconds, selects a duelist, and records the countdown, dice throws, and table lighting change.

Start the app in one terminal and run the recorder in another.

```sh
npm run dev -- --host 127.0.0.1 --port 5182 --strictPort
node scripts/film.mjs
```

Install Playwright Chromium with `npx playwright install chromium` if it is missing. Both `ffmpeg` and `ffprobe` must be available on the command path.

The default output is `.cache/rolluminati-preview.mp4` at 390 × 844. To capture the larger portrait size or use a preview server, set the URL and output explicitly.

```sh
FILM_URL=http://127.0.0.1:5182 node scripts/film.mjs --size=430x932 --out=.cache/rolluminati-large.mp4
```

The browser runs muted. An initialization hook routes the Web Audio output into a separate recording stream instead of the speakers. The recorder measures the video's start and the audio graph's activation on the same browser clock. FFmpeg locates a brief synchronization marker in the Playwright video, trims it out, and adds silence before the first captured audio sample. Raw captures remain in a run-specific `.cache/film-*` directory for inspection.

Use a server with stable assets for the recording. A source change that triggers a full reload or alters the scene during capture can invalidate the audio and video alignment.
