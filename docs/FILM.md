# Portrait preview recorder

The recorder uses Playwright Chromium and FFmpeg to make a portrait MP4 with the game's actual audio. It starts in a fresh browser context with reduced motion off. A tap on the night poppy unlocks the soundtrack. The recorder opens and closes Settings to hear the latch, changes to day, looks at the four duelists, selects the hare, and records a countdown, dice throws, the table lighting change and the first gem.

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

The browser runs muted. An initialization hook routes the Web Audio output into a separate recording stream instead of the speakers. The recorder aligns the timestamps of Chromium compositor frames with the browser's audio origin. FFmpeg retains the actual frame intervals, adds silence before the first sample, and fades the final tail. There is no frame interpolation. The raw audio and timing log remain in a run-specific `.cache/film-*` directory. Temporary JPEG frames are discarded after a successful encode. Set `FILM_DPR=2` for a high-density capture. The recorder adds overhead, so always use the separate frame survey to assess game performance.

Use a server with stable assets for the recording. A source change that triggers a full reload or alters the scene during capture can invalidate the audio and video alignment.
