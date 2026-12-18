# Hare and badger recordings

The hare uses recordings of real snowshoe hares (*Lepus americanus*) in the wild. The two original files are examples of chewing and hopping captured by collar-mounted microphones. Twenty non-overlapping cuts alternate between the two recordings. These are movement sounds for the character. [Chewing supplement](https://doi.org/10.3389/fevo.2019.00154.s001) · [Hopping supplement](https://doi.org/10.3389/fevo.2019.00154.s002)

Hare recordings © 2019 Emily K. Studd, Melanie R. Boudreau, Yasmine N. Majchrzak, Allyson K. Menzies, Michael J. L. Peers, Jacob L. Seguin, Sarah G. Lavergne, Rudy Boonstra, Dennis L. Murray, Stan Boutin, and Murray M. Humphries. *Use of Acceleration and Acoustics to Classify Behavior, Generate Time Budgets, and Evaluate Responses to Moonlight in Free-Ranging Snowshoe Hares*, Frontiers in Ecology and Evolution 7, article 154. The original supplements and derived hare sprites are licensed under **CC BY 4.0**. [Paper](https://doi.org/10.3389/fevo.2019.00154) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The badger uses ten non-overlapping cuts from *European Badger (Meles meles)*, recorded by Aubrey John Williams at Chobham Place, Surrey, England, on 24 February 1975. The recording is © The British Library Board, shelfmark W1CDR0001490 BD4. The original and derived badger sprite are licensed under **CC BY-SA 4.0**. [Original field recording](https://commons.wikimedia.org/wiki/File:European_Badger_(Meles_meles)_(W1CDR0001490_BD4).ogg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

The second badger sprite (`animal-3-b`) uses ten non-overlapping cuts from *badger eating peanuts* by TEDAgame, published 10 July 2020 under **CC0 1.0**. The recordist identifies the animal as a badger. The game uses these recorded eating sounds for quiet jaw and idle gestures. The edits were made from the official HQ preview and include downmixing, filtering, trimming, fades, level adjustment, and short room reflections. The derived sprite is also dedicated under CC0 1.0. [Freesound recording](https://freesound.org/people/TEDAgame/sounds/527390/) · [Official HQ preview](https://cdn.freesound.org/previews/527/527390_9311684-hq.mp3) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

## Sprite layout

All files decode to 20 seconds of mono PCM. Take indexes run from 0 to 9, with playback offsets at twice the index in seconds. Each take uses a short source cut, fades, light filtering, gain adjustment, and a short series of quiet room reflections. The badger recording also received mild spectral noise reduction. The last half-second of every slice is silent at a −80 dBFS threshold. Across both encodings and every take, decoded sample peaks are between −11.1 and −10.1 dBFS.

| Take index | `animal-2` source seconds | `animal-2-b` source seconds | `animal-3` source seconds | `animal-3-b` source seconds |
| --- | --- | --- | --- | --- |
| 0 | Chew 0.39–0.87 | Chew 2.86–3.30 | 6.48–6.72 | 0.070–0.300 |
| 1 | Hop 1.13–1.61 | Hop 2.95–3.40 | 7.00–7.19 | 1.490–1.910 |
| 2 | Chew 1.13–1.60 | Chew 3.83–4.36 | 4.03–4.18 | 2.155–2.595 |
| 3 | Hop 1.73–2.26 | Hop 6.61–7.20 | 4.23–4.37 | 3.050–3.493 |
| 4 | Chew 2.01–2.53 | Chew 5.69–6.17 | 7.31–7.48 | 5.225–5.665 |
| 5 | Hop 2.36–2.86 | Hop 8.67–9.41 | 3.795–4.006 | 7.455–7.880 |
| 6 | Chew 4.57–4.99 | Chew 9.60–10.01 | 5.49–5.739 | 8.440–8.740 |
| 7 | Hop 3.75–4.09 | Hop 12.35–12.68 | 5.985–6.22 | 9.610–10.105 |
| 8 | Chew 10.77–11.32 | Chew 12.97–13.47 | 4.445–4.75 | 12.210–12.570 |
| 9 | Hop 10.91–11.32 | Hop 15.36–15.84 | 5.02–5.26 | 16.938–17.369 |

Render the second badger bank with `python3 scripts/badger-encore.py /path/to/527390_9311684-hq.mp3`. The script checks the exact preview's SHA-256 and uses FFmpeg to encode 48 kHz mono Ogg Opus and MP3. The second bank's decoded peaks are −10.7 to −10.2 dBFS, and the full two-second slots measure −43.5 to −38.5 dBFS RMS.

### Lièvre playback

Both banks stay intact. The game skips zero-based takes 9 and 17 (a hard impact and a bright rustle). The other 18 recordings play 3 dB lower than the general wildlife mix, with a total cut of 6 dB for takes 8, 10 and 13. The same trim follows individual level matching for selection, idle and gesture playback in both palettes. Even IDs are chewing, odd IDs are movement. See [selection and gain](../src/wildlife.ts).

### How recordings rotate

Each animal has its own listening history for the current session. Selection and combat share it across both palettes. With both banks available, an unrestricted preview skips the eight most recently used distinct takes. Gesture sounds first match the movement, then set aside recent matches while keeping at least half the remaining pool available. This lets a small gesture bank keep playing without falling back to an unsuitable sound. Cancelled downloads leave the history unchanged.

### Short transient balance

After the base trims above, each take has one additional static adjustment of at most 2 dB. This keeps the original distance between preview, passive and gesture levels. It leaves the animal’s attack and decay intact. No sample analysis was added to the browser.

Run `npm run audio:balance` with FFmpeg installed. The [measurement script](../scripts/wildlife-mix.ts) decodes both formats at 48 kHz mono and measures the strongest 20 ms RMS window of each two-second cut after the base gain. It takes the louder encoding per take, finds the species median among eligible takes, and leaves levels within 1.5 dB of that median alone. After changing recordings, review the results and regenerate the [trim table](../src/wildlife-trim.ts) with `npm run audio:balance -- --write`.

| Animal | Ogg spread before → after | MP3 spread before → after |
|---|---|---|
| Fox | 6.5 → 3.5 dB | 6.2 → 3.2 dB |
| Raven | 10.1 → 7.6 dB | 10.1 → 7.7 dB |
| Hare | 7.2 → 3.3 dB | 7.1 → 3.7 dB |
| Badger | 8.1 → 4.6 dB | 8.0 → 4.7 dB |

These figures compare the quietest and loudest short peaks within each species before the room filter and reverb. They do not measure perceived loudness in a live duel.
