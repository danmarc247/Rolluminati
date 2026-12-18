# Rolluminati audio

## Vesper Waltz and game cues

“Vesper Waltz” is an original 64-measure score composed for Rolluminati and performed on Alexander Holm’s sampled Yamaha C5. The piano carries the melody and salon-waltz accompaniment through A minor, C major, D minor, and a higher A-minor reprise. The arrangement uses two sampled touch layers, slightly rolled left-hand chords, restrained inner voices, phrase-level rubato, and a quiet stereo room tail. It is rendered in Ogg Opus and MP3. The sampled performance is released under CC BY 3.0 Unported. [Sample library](https://github.com/sfzinstruments/SalamanderGrandPiano) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

To reproduce the day opener, use the same Python environment, FFmpeg and two Salamander audio directories described below. The score is included in the script.

```sh
python3 scripts/music-vesper.py VELOCITY_5_AUDIO_DIR VELOCITY_9_AUDIO_DIR
```

The track runs for about 1 minute 42 seconds. FFmpeg measured −21.2 LUFS and
−4.4 dBTP for Opus, and −21.7 LUFS and −5.0 dBTP for MP3. The final quarter
second is below −89 dBFS RMS in both formats.

The two cover bridges layer original Yamaha C5 recordings with soft recorded harp, pizzicato cello and distant violin. Secondary throws use excerpts from the [Kenney Casino Audio](https://kenney.nl/assets/casino-audio) dice banks and the nine clicks per palette use the VSCO log drum. After the dedicated dice banks are available, build these assets with the pinned VSCO cache and the Salamander velocity-5 directory.

```sh
python3 scripts/music-jingles.py VELOCITY_5_AUDIO_DIR PATH_TO_ROOM_SOURCES
```

This renderer also records the soft day harp and night bell room accents with original samples. The older C++ cue builder is an archival renderer. The shipped event bank comes from the sample workflows below.

### Recorded instruments

The final combat cues use bells, gong, log drum, timpani, harp, strings and flute from [Versilian Studios’ VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/), released under CC0. [The authoring script](../scripts/chamber.py) records the exact source paths and pinned library revision. It uses 68 recorded articulations, different orchestration in each light, level matching, fade envelopes and quiet reflections. From the repository root with Python, NumPy, curl and FFmpeg available, run the following after earlier cue and sprite builders.

```sh
python3 scripts/chamber.py --fetch
python3 scripts/chamber.py
node scripts/credits.mjs
```

The countdown uses instruments only. The game has no narration or spoken countdown.

## Erik Satie’s Ogive No. 1

The night title uses a new rendering of Erik Satie’s *Ogive No. 1*, composed in 1886 and first published in 1889. David Cooke released his MIDI transcription into the public domain. The arrangement uses Cooke’s tempo map and a sampled piano with soft pedal tails and restrained stereo hall reflections. It runs for about 1 minute 32 seconds. [First-edition score](https://ks15.imslp.org/files/imglnks/usimg/d/d2/IMSLP919698-PMLP189442-Satie-Ogives-FE-color.pdf#page=3) · [MIDI and public-domain dedication](https://commons.wikimedia.org/wiki/File:Erik_Satie_-_Ogive_No.1.mid?uselang=zh-cn)

The score also informs an original, separately streamed violin line made from softly bowed acoustic violin recordings from VSCO 2 Community Edition. It enters only in selected phrases and sits behind the piano with gentle retuning, restrained levels, and short reflections. The layer swells with activity. Both title pianos have steady baseline levels within their scene envelopes.

The piano audio uses Alexander Holm’s **Salamander Grand Piano V3**, recordings of a Yamaha C5 licensed under **Creative Commons Attribution 3.0 Unported**. The project adapts two velocity layers by retiming and repitching individual note samples, shaping their releases, and mixing them into the final performance. The source layers were taken from Jan Forst’s Ogg packaging of the library, version 1.0.5. The same velocity-5 samples provide short, reverberant piano accents in the cover-change sounds. The day-to-night cue, “Eclipse,” lasts 3.6 seconds and combines a descending piano phrase with softly plucked harp, a recorded pizzicato cello bass, and a reversed harp reflection. Its night-to-day counterpart, “Daybreak,” traces a rising piano and harp figure with a warm room tail. Both recordings run for 3.6 seconds. The first audio gesture warms both transition recordings. Decoded effects share a 28 MiB cache, with the two small transition samples retained for theme switches. If the piano bridge misses its entrance, a short arrangement of recorded harp and cello plays across the gap. [Original sample library](https://github.com/sfzinstruments/SalamanderGrandPiano) · [CC BY 3.0 license](https://creativecommons.org/licenses/by/3.0/) · [Ogg sample packaging](https://github.com/darosh/samples-piano)

To reproduce the track, install Python packages `mido` and `numpy` in your rendering environment and have FFmpeg available. Download [Cooke’s MIDI](https://upload.wikimedia.org/wikipedia/commons/0/08/Erik_Satie_-_Ogive_No.1.mid) and unpack the [velocity 5](https://registry.npmjs.org/@audio-samples/piano-velocity5/-/piano-velocity5-1.0.5.tgz) and [velocity 9](https://registry.npmjs.org/@audio-samples/piano-velocity9/-/piano-velocity9-1.0.5.tgz) bundles into separate directories. Pass each bundle’s `package/audio` directory to the renderer. The violin takes come from the pinned VSCO cache. Use `--strings-only` to rebuild only the violin stem.

```sh
python3 scripts/music-moonlight.py PATH_TO_MIDI VELOCITY_5_AUDIO_DIR VELOCITY_9_AUDIO_DIR
```

The night title pairs the first Ogive with its distant violin stem. The day title pairs Vesper Waltz with the daytime sound bank. Theme changes begin a 3.6-second handover with the outgoing piano first, followed by a short recorded bridge and the new piano. Pause and tab visibility changes use shorter fades. It starts only the selected soundtrack at unlock and caches cues on demand. It waits until the piano has started before requesting the violin stem. Short cooldowns and a compressor keep rapid cues from piling up. It serves Ogg Opus and MP3 locally. The authoring dependencies and individual piano samples are used only to render the assets.

Each lighting mode has 81 recorded instrument performances across nine cue families, nine clicks and ten secondary throws. The separate 35-take dice bank normally supplies throws after it loads. Controls, mechanisms and chamber accents have their own banks. At table entry the game warms the first chamber reel, countdown and start cues. Additional takes load during play. The final five takes for each primary cue share a sprite.

Each style has eleven pieces available through Settings. Two pieces have dedicated title and casting assignments. The remaining nine rotate in that style’s duel playlist. A track that fails in both formats is skipped for the rest of the session. [Night recordings and credits](ENCORES.md) · [Daytime recordings and credits](DAYTIME.md)

## Gothic foley and room ambience

The night room accents use low church-bell resonance, an opening door, and small metal mechanisms. The daylight accents use drier paper rustle, small bells, and distant harp. The foley comes from edited CC0 recordings and uses short room reflections. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

- Kenney Vleugels, *RPG Audio*. Book flips 2 and 3, book opening, door opening 1, creak 3, metal click, and metal latch. [CC0 source pack](https://kenney.nl/assets/rpg-audio) · [OpenGameArt archive](https://opengameart.org/content/50-rpg-sound-effects)
- dsp9000, *Old Church Bell.wav*. The bell appears occasionally in the night room mix. [Freesound 76405, CC0](https://freesound.org/people/dsp9000/sounds/76405/)
- PWL, *Bell dings/chimes*. The second chime colors the day room mix and selected menu mechanisms. [OpenGameArt, CC0](https://opengameart.org/content/bell-dingschimes)
- senorstudy, *Large Empty Church Hall*, and TSP-Talk, *Quiet Winter Night with Light Snow & Wind*. Their hall and air recordings form the night loop, with another soft air excerpt used as an occasional event. [Freesound 437285, CC0](https://freesound.org/people/senorstudy/sounds/437285/) · [Freesound 845502, CC0](https://freesound.org/people/TSP-Talk/sounds/845502/)
- Nox_Sound, *Ambiance_Fountain_Small_Loop_Stereo*, and Magnesus, *Forest birds – ambient seamless loop*. The fountain forms the day loop and a short bird excerpt plays occasionally. [Freesound 676173, CC0](https://freesound.org/people/Nox_Sound/sounds/676173/) · [Freesound 723913, CC0](https://freesound.org/people/Magnesus/sounds/723913/)

The room ambience starts quietly after the first gesture. Each lighting has three seamless beds and seven occasional accents, for 20 environmental tracks across both styles. The room advances to its next bed after 45–75 seconds, using an eight-second crossfade. Alternate beds load when first needed, while the original continues playing. The first accent follows the room bed by 6–16 seconds. Subsequent accents are spaced 15–25 seconds apart and avoid immediate repeats. Accents continue on their own schedule across bed changes. [Additional room scenes and source credits](AMBIENCE.md)

The ambience fades across style changes and when the game pauses or the tab is hidden. The Ambience setting mutes room loops and accents independently of character sound and interface effects. A bed or accent that finishes loading after a theme change or pause cannot enter the new room.

The alternate loops use the CC0 recordings listed above, with circular crossfades at the seams, filtered stereo reflections, and room-matched playback levels.

| Asset stem | Room | Field recordings |
| --- | --- | --- |
| `ambience-night-bed-2` | Stone stairwell | senorstudy’s church room and TSP-Talk’s night air |
| `ambience-night-bed-3` | Moonlit garden wall | TSP-Talk’s night air and senorstudy’s church room |
| `ambience-day-bed-2` | Garden canopy | Magnesus’s birds and senorstudy’s church room |
| `ambience-day-bed-3` | Water under the colonnade | Nox_Sound’s fountain, Magnesus’s birds and senorstudy’s church room |

To rebuild, extract the listed Kenney originals into a source folder and save PWL’s second bell as `bell_ding2.wav`. Save the Freesound MP3 previews as `old-church-bell.mp3`, `church-room.mp3`, `night-air.mp3`, `fountain.mp3`, and `birds.mp3`. Run the ambient renderers from the repository root, and use the short cue renderer above to rebuild the night bell and day harp accents.

```sh
python3 scripts/music-ambience.py PATH_TO_ROOM_SOURCES
python3 scripts/music-ambience-beds.py PATH_TO_ROOM_SOURCES
python3 scripts/music-ambience-scenes.py PATH_TO_ROOM_SOURCES
```

## Scene balance and transition timing

Call `sound.stage('home' | 'cast' | 'table' | 'result')` once at the beginning of each scene entrance. Home, cast, and result settle around the half-second reveal. The table keeps music, room ambience, and ordinary interface cues lower through the three-second countdown, then raises their levels gradually. Animal motifs and throws remain in the foreground. They open a shallow, brief space in the music without interrupting the separate scene or soundtrack fades.

The day/night gesture may preload and start the destination soundtrack behind zero gain. The audio handover starts when the new palette takes effect. The outgoing piano fades for 0.86 seconds, the bridge starts at about 0.92 seconds, and the incoming piano begins to rise at 2.49 seconds. The bridge’s quiet tail fades beneath that entrance, and both fades settle at 3.6 seconds. A cold gesture goes straight to the destination with the same bridge and no outgoing track. If the new piano buffers past its entrance, it eases in from silence as soon as playback is ready.

Night piano receives a gentle treble shelf and a quiet stereo hall send, with early reflections and a diffuse tail under a second. Day piano keeps its direct presence. The night reflections pass through the same track fade as its dry signal, so neither night piano nor its hall tail crosses the central dip. The settings switch for effects also controls the bridge, independently of music.

`sound.previewAnimal(id)` voices the character card in either selection grid after 130 ms of mouse hover or keyboard focus. Leaving a card before the dwell cancels the preview. Activating a card, including a touch selection, requests the sound immediately. An activation within 850 ms of the same character's preview shares the existing sound. When changing characters, the previous recording fades over 140 ms and its pending decode is discarded if it arrives late. A quieter version of the character's original motif, played with sampled harp, violin pizzicato, or cello pizzicato, accompanies the randomly chosen recording.

`sound.whisper(id)` plays an optional two-second passive wildlife variation for the fox, raven, hare, or badger. Each animal sprite contains ten variants. Passive wildlife sits low in the room mix, with a quiet reflection and a shared cooldown. Direct previews and passive calls share a 1.5 dB lift before the effects bus. Recent foreground effects suppress it. The game skips optional sprites that are absent from the build.

Each character has two banks of ten takes, for 80 shared clips. Opus and MP3 encode the same performances. These are individual edits of field recordings, some taken from a common recording. [The badger and hare edit list](HARE-BADGER.md) identifies every source interval. The badger’s second bank follows small jaw movements with quiet feeding sounds. Its first bank supplies calls. The hare has feeding and movement sounds. Fox and raven use the ten shortest calls for quieter gestures, ranked by the time between 10% and 90% of each cut’s cumulative energy.

Passive whispers without a gesture have a shared 6.8-second cooldown. Spontaneous gestures wait for at least 9 seconds in the scene and 16 seconds since the last passive wildlife request. On those gestures the sample's energy centre is aligned to the leading movement of the head or muzzle. Each cue is checked again before playback and is dropped if the gesture is gone, the active portrait changed, the scene moved on, the audio is late or a louder cue needs space. The most recent take cannot repeat immediately. A bounded gain adjustment keeps variations close in level while preserving their natural contours.

## Recorded interface signals

The prelude's progress notes, character motifs, slow-loading controls and Settings latches, and the backup day/night bridge use an inlined 10 KB bank of original VSCO 2 Community Edition recordings. The log drum supplies short physical contacts. Harp, violin pizzicato, and cello pizzicato supply the pitched cues. Playback transposes the original samples and shapes their attacks and tails. The main control sprites, Settings latch sprites, and recorded piano bridges keep their normal routing. The compact bank can decode during the prelude and needs no separate request.

To rebuild it, use the pinned CC0 source cache from `scripts/chamber.py --fetch` and run `python3 scripts/music-signals.py`. The bank uses the low and high log drum, harp F4, violin pizzicato E4, and cello pizzicato G3 recordings listed in the [chamber renderer](../scripts/chamber.py). Settings links to the VSCO provenance through **Music & credits** and **All music, sources and licences**. The piano bridges retain their separate Salamander attribution in the full credits.

## Antique control sounds

Each style adds 24 independently edited control sounds, four takes each for
brass presses, switches, slider notches, entering a panel, returning, and hover.
Night uses slower latches, muted hinges, and darker reflections. Day uses
lighter brass catches, paper, and shorter reflections. The control sprites
reuse the CC0 Kenney RPG Audio and PWL bell sources listed above. Each take
combines selected excerpts with timing, pitch, filtering, gain, fades, stereo
placement, and a short room response tailored to its role.

`sound.control('brass' | 'switch' | 'notch' | 'enter' | 'back' | 'hover')`
selects a non-repeating take from the active style. Rapid interactions share a
cooldown and yield to more important effects. Hover is quieter and has a
separate longer cooldown. The game loads one sprite for each style on demand,
with a small local tap covering the first activation during a download.

Rebuild both sprite formats from the same licensed room sources described
above with `python3 scripts/music-controls.py PATH_TO_ROOM_SOURCES`.

## Settings latches

When a duel opens, the two medallions use the existing seating takes from these
sprites. Each take plays quietly on the side of its portrait after the entrance
animation settles. The same latch render supplies both browser formats.

The two Settings sprites each run for 3.2 seconds. They contain, in order, two
opening and two closing takes with 0.8 seconds per take. The opening gestures
release a pin before the hinge moves. The closing gestures seat the body
first, followed by a shorter latch catch. Night uses lower door and metal
resonances and a longer room response. Day favors brighter pin clicks and
shorter reflections. The starts and ends of every slice have room for fades.
The source peaks are −17.5 dBFS at night and −18 dBFS by day, with the longer
closing transients a decibel lower. A playback gain of 0.75 keeps the dry peaks
near −20 dBFS before the shared effects bus.

Play each take by its fixed 0.8-second offset and duration. Some MP3 decoders
expose trailing encoder padding. The quiet margins keep it outside the
audible gestures.

The mixes use edited excerpts from Kenney Vleugels’s *RPG Audio*
(`metalClick.ogg`, `metalLatch.ogg`, `creak3.ogg`, `bookOpen.ogg`,
`doorOpen_2.ogg`, and `doorClose_1.ogg` through `doorClose_4.ogg`), plus short
resonant excerpts of PWL’s second bell from *Bell dings/chimes*. The excerpts
were trimmed, repitched, filtered, faded, layered, and placed in stereo with
short reflections. [Kenney RPG Audio](https://kenney.nl/assets/rpg-audio) ·
[PWL Bell dings/chimes](https://opengameart.org/content/bell-dingschimes) ·
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

To rebuild both encodings, save the original Kenney ZIP as `rpg.zip` and
the second PWL bell as `bell_ding2.wav` in the same source folder.
Run `python3 scripts/music-latches.py PATH_TO_ROOM_SOURCES` with FFmpeg available.

## Sampled dice throws

Each style has 35 dedicated throws in five seven-take sprites. Each take
combines genuine Kenney *Casino Audio* throws, individual dice, and occasional
grabs or shakes. Edits vary release timing, impact spacing, pitch, and stereo
position. Day uses brighter wood and shorter reflections. Night shades the
same real materials toward felt and a darker room. The original throw cues
remain available while the dedicated bank loads.

Only the selected bank begins loading on the first throw. The next bank is
prepared near the end of the current one. Every take plays once per full
rotation, in shuffled groups, before any can repeat. A gain of 0.94 on the dedicated takes and 0.63 on the denser opening fallback keeps the first throw subdued. Both share the effects bus and brief music ducking.

All source recordings are by Kenney Vleugels and are CC0 1.0. The sprites
contain edited mixes of those recordings. [Casino Audio](https://kenney.nl/assets/casino-audio) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

```sh
python3 scripts/music-dice.py PATH_TO_CASINO_AUDIO
```

## Live accents and timing

[The accent score](../src/chimes.ts) selects among three recorded performances for each of twenty events in each light. Five reels each hold twelve 1.56-second slots. A change of initiative must last 185 ms before its cue, and repeated changes cannot retrigger any lead cue within 680 ms. A high-purity hit has both a stronger transient and a longer answer. Playback uses the effects bus and observes visibility, mute and attenuation.

When multiple chamber attacks overlap, each arriving accent leaves a little room for the attacks already sounding. The trim weakens as the previous attacks age and settles by 720 ms. It applies only to the incoming chamber sample, so existing tails, wildlife and score keep their own levels and fades.

On the first visit a browser may block audio until a gesture. A touch or keyboard activation while the progress rail is still on screen enables its rising four-step cue. The loading screen never requires this gesture. A fast load may complete silently. Do not initialize a second audio context.



## Load and transfer

The title waits for the orientation-specific opening and Vitrail covers, the enamel control sheet, and menu fonts, with a 3.5-second limit. When Data Saver permits, the prelude gives the dice renderer up to 480 ms of the loading window to prime shaders on a tiny surface. The first table takes that stage if still available. After 90 seconds of inactivity or page exit, it is released.

The prelude prepares a single suspended audio context while the pictures and fonts load. The graph stays disconnected and media requests wait for a trusted gesture. If the browser requires a gesture to construct the context, the first gesture retries. The first valid gesture starts the selected piano track and its room loop if enabled. Gameplay, wildlife, and control samples load on demand. A day/night gesture can start the destination track for its handover. The piano's next-track preparation and the Ogive's delayed violin stem are separate from initial loading. Ogg Opus and MP3 are shipped as alternatives. Playback normally downloads one encoding per asset and tries MP3 if a supported Ogg file fails.

On iOS Safari, backgrounding can leave the audio context in an interrupted state. Returning to a visible tab or restoring the page from the back-forward cache attempts to resume it. If the browser requires user activation, the next playback gesture retries with the existing graph and score state.

The current tree ships 189 audio asset pairs and 23 WebPs. Both encodings together occupy about 78 MiB on disk. A single visit requests only the assets it uses.

## Score by scene

| Scene | Night | Day |
| --- | --- | --- |
| Title | Satie’s *Ogive No. 1* | *Vesper Waltz* |
| Casting | Satie’s *Sa Taille* | Mendelssohn’s *Folk Song*, Op. 53 No. 5 |
| Duel | Nine other night pieces | Nine other day pieces |

Each duel palette has its own shuffled rotation. All nine pieces play before
the deck is reshuffled, and the same piece cannot straddle the shuffle. A brief
visit to another screen leaves the active piece in place. Longer visits bring
in the new scene’s piece and remember the previous musical position. The
result screen keeps the duel score, and the next-track button can still skip
from Settings.

The next duel piece prepares during the final seconds of the current piece.
A round break can also change the score once the current piece has played at
least 100 seconds. Both phrases reach silence at the handover so that unrelated
chords stay clear. The title, casting, and result scenes have softer levels.
During a quiet duel stretch, the piano eases down over several beats and rises
gently with play. The piano recordings retain their original phrasing.

### Live reflections for sampled motifs

The sampled animal motifs and the harp progress notes share a quiet, wet-only
stereo reflection. Day uses a short 210 ms room and night uses a 330 ms hall,
with 23 ms and 34 ms of pre-delay respectively. The sampled attacks stay on
their existing direct path. The current reflection fades away on a theme change,
mute, pause or backgrounding. Chamber strikes, dice, control sprites and the
piano bridges keep their recorded or offline-mixed ambience.

### Additional solo piano and ambience

The night duel rotation includes Tchaikovsky’s *Old French Song*, and the day
rotation includes Mendelssohn’s *Inquiétude*. Both use the sampled Yamaha C5
and public-domain Mutopia MIDI files. The night title’s playback gain drops
from 0.38 to 0.32, about 1.5 dB, to bring the louder title master closer to
the daytime score while keeping the acoustic violin accompaniment.

A quiet folio in the reading room and water and birds on the terrace join the
alternating room accents. These arrangements use recorded sources throughout.
Their filtered stereo reflections and short fades follow the existing
independent ambience settings and playback schedule.
