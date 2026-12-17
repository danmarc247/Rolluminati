# Night piano encores

The night playlist draws from lesser-played solo piano repertoire, including three works by Erik Satie. Each recording follows its Mutopia score with tempo phrasing, a soft piano attack, shaped releases, early stereo reflections, and a quiet hall tail that falls away over about a second. Each asset comes in Ogg Opus and MP3.

| Asset under `public/audio/` | Composition | MIDI contributor and license |
| --- | --- | --- |
| `nocturne` | Erik Satie, Gnossienne No. 2 | Frédéric Duperray, CC BY-SA 4.0. [Mutopia 2130](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2130) |
| `nocturne2` | Erik Satie, Sa Taille from *Trois Valses distinguées* | Knute Snortum, CC BY-SA 4.0. [Mutopia 2021](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2021) |
| `nocturne3` | Erik Satie, *Enfantillages pittoresques* | Frédéric Duperray, CC BY-SA 4.0. [Mutopia 2132](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2132) |
| `nocturne4` | Robert Schumann, Romanze in F-sharp major, Op. 28 No. 2 | Rune Zedeler, public domain. [Mutopia 314](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=314) |
| `nocturne5` | Frédéric Chopin, Prelude in C-sharp minor, Op. 45 | Keith O’Hara, public domain. [Mutopia 1776](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1776) |
| `nocturne6` | Edvard Grieg, Album Leaf in E minor, Op. 12 No. 7 | Knute Snortum, CC BY-SA 4.0. [Mutopia 2194](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2194) |
| `nocturne7` | Felix Mendelssohn, Song Without Words, Op. 85 No. 1 | Ryan Prince, public domain. [Mutopia 1744](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1744) |
| `nocturne8` | Alexander Scriabin, Prelude in C major, Op. 11 No. 1 | Keith O’Hara, public domain. [Mutopia 1779](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1779) |
| `nocturne9` | Franz Schubert, Impromptu in A-flat major, D. 935 No. 2 | Ph. Raynaud, public domain. [Mutopia 1195](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1195) |
| `nocturne10` | Pyotr Ilyich Tchaikovsky, Old French Song, Op. 39 No. 16 | David McNamara, public domain. [Mutopia 2080](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2080) |

All performances use Alexander Holm’s **Salamander Grand Piano V3** under CC BY 3.0 Unported. The renderer retimes and repitches stereo samples from two velocity layers of Jan Forst’s Ogg package, shapes their releases, mixes and reverberates the performances, then adjusts their integrated loudness. The compressed assets carry the score and sample credits in their metadata. [Original sample library](https://github.com/sfzinstruments/SalamanderGrandPiano) · [Ogg packaging](https://github.com/darosh/samples-piano) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

The Satie and Grieg renders are licensed under **CC BY-SA 4.0 International** as adaptations of the credited transcriptions. The six other renders use public-domain MIDI sources and are licensed under **CC BY 3.0 Unported**. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) · [Mutopia licensing details](https://www.mutopiaproject.org/legal.html)

## Render verification

The first nine recordings total about 24 minutes and 25 seconds. FFmpeg decoded both encodings of every recording. Opus measures −22.5 LUFS throughout, MP3 measures −23.0 to −22.9 LUFS, and decoded true peaks stay below −5 dBTP. The longest recording is 3.3 MB in Opus and 4.6 MB in MP3. Old French Song adds 51 seconds, at −22.5 LUFS in Opus and −22.9 LUFS in MP3, with a true peak of −8.9 dBTP in both.

## Reproducing the renders

Download the MIDI from the corresponding Mutopia page. Unpack the two sample bundles and pass their `package/audio` directories separately. The renderer uses Python 3, `mido`, `numpy`, and FFmpeg with `libopus` and `libmp3lame`. [Velocity 5 sample archive](https://registry.npmjs.org/@audio-samples/piano-velocity5/-/piano-velocity5-1.0.5.tgz) · [Velocity 9 sample archive](https://registry.npmjs.org/@audio-samples/piano-velocity9/-/piano-velocity9-1.0.5.tgz)

```sh
python3 scripts/music-encores.py TRACK_NAME PATH_TO_MIDI VELOCITY_5_AUDIO_DIR VELOCITY_9_AUDIO_DIR
```
