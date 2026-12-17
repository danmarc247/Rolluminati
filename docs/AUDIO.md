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

The renderer models detuned piano strings, bowed and reed-like voices, solid-body impacts, and resonant metal and glass. The dice roll, single-die counter, and wager cues blend this synthesis with Kenney Vleugels’s *Casino Audio* foley, released under CC0 1.0. The roll alternates between mixes using `dice-throw-1.ogg` and `dice-throw-3.ogg`. The counter uses `die-throw-4.ogg`, and the wager uses `chip-lay-2.ogg`. The recordings were filtered, mixed quietly, and given short room reflections. [Kenney Casino Audio](https://kenney.nl/assets/casino-audio) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

Day and night have separate recordings for every gameplay cue, including each bank’s two dice rolls. Daytime uses brighter piano voicings, shorter room reflections, and warmer wooden impacts. Its four foley blends use Kenney’s `dice-throw-2.ogg`, `die-throw-2.ogg`, `dice-grab-1.ogg`, and `chips-stack-2.ogg` under the same CC0 license.

To reproduce both formats, extract the `Audio` directory from the Casino Audio archive and run `python3 scripts/music-build.py PATH_TO_AUDIO VELOCITY_5_AUDIO_DIR` from the repository root, using the Salamander velocity-5 directory described below. To rebuild the waltz in the same run, add `--velocity9 VELOCITY_9_AUDIO_DIR`. [OpenGameArt archive mirror](https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips) The script requires Python 3, a C++17 compiler available as `c++`, and FFmpeg with `libopus` and `libmp3lame` encoding support.

## Erik Satie’s Ogive No. 1

The night title uses a new rendering of Erik Satie’s *Ogive No. 1*, composed in 1886 and first published in 1889. David Cooke released his MIDI transcription into the public domain. The arrangement uses Cooke’s tempo map and a sampled piano with soft pedal tails and restrained stereo hall reflections. It runs for about 1 minute 32 seconds. [First-edition score](https://ks15.imslp.org/files/imglnks/usimg/d/d2/IMSLP919698-PMLP189442-Satie-Ogives-FE-color.pdf#page=3) · [MIDI and public-domain dedication](https://commons.wikimedia.org/wiki/File:Erik_Satie_-_Ogive_No.1.mid?uselang=zh-cn)

The score also informs an original, separately streamed synthetic violin line. It enters only in selected phrases, with three gently detuned voices and short reflections that place it behind the piano. The violin layer swells gently with activity. Both title pianos have steady baseline levels within their scene envelopes.

The piano audio uses Alexander Holm’s **Salamander Grand Piano V3**, recordings of a Yamaha C5 licensed under **Creative Commons Attribution 3.0 Unported**. The project adapts two velocity layers by retiming and repitching individual note samples, shaping their releases, and mixing them into the final performance. The source layers were taken from Jan Forst’s Ogg packaging of the library, version 1.0.5. The same velocity-5 samples provide short, reverberant piano accents in the start, heal, victory, defeat, and cover-change sounds. The day-to-night cue, “Eclipse,” lasts 3.6 seconds and combines a descending piano phrase with original glass-like harmonics, a soft bass tone, and a reversed room reflection. Its night-to-day counterpart, “Daybreak,” traces a rising piano figure and has a warmer bass tone and a three-second hall tail. The first audio gesture warms both transition recordings. Decoded effects share a 28 MiB cache, with the two small transition samples retained for theme switches. If the assigned sample still misses the bridge entrance, a short built-in Web Audio voicing covers that entrance while the asset finishes loading. [Original sample library](https://github.com/sfzinstruments/SalamanderGrandPiano) · [CC BY 3.0 license](https://creativecommons.org/licenses/by/3.0/) · [Ogg sample packaging](https://github.com/darosh/samples-piano)

To reproduce the track, install Python packages `mido` and `numpy` in your rendering environment and have FFmpeg available. Download [Cooke’s MIDI](https://upload.wikimedia.org/wikipedia/commons/0/08/Erik_Satie_-_Ogive_No.1.mid) and unpack the [velocity 5](https://registry.npmjs.org/@audio-samples/piano-velocity5/-/piano-velocity5-1.0.5.tgz) and [velocity 9](https://registry.npmjs.org/@audio-samples/piano-velocity9/-/piano-velocity9-1.0.5.tgz) bundles into separate directories. Pass each bundle’s `package/audio` directory to the renderer.

```sh
python3 scripts/music-moonlight.py PATH_TO_MIDI VELOCITY_5_AUDIO_DIR VELOCITY_9_AUDIO_DIR
```

The night title pairs the first Ogive with its distant violin stem. The day title pairs Vesper Waltz with the daytime sound bank. Theme changes begin a 3.6-second handover with the outgoing piano first, followed by a short recorded bridge and the new piano. Pause and tab visibility changes use shorter fades. It starts only the selected soundtrack at unlock and caches cues on demand. It waits until the piano has started before requesting the violin stem. Short cooldowns and a compressor keep rapid cues from piling up. It serves Ogg Opus and MP3 locally. The authoring dependencies and individual piano samples are used only to render the assets.

Each style has eleven sampled gameplay cue families. Most have nine takes and the fallback dice cue has ten. The separate 35-take dice bank normally supplies throws after it loads. The brief click marks a die entering the queue. The antique control sprites serve menu interactions. The takes vary voicing, phrasing, timing, impact material, or captured foley. The melodic takes use original short phrases with occasional Salamander samples and quiet room reflections. The additional rolls use more CC0 dice throws, grabs, and shakes from the same Kenney pack.

The game does not preload the sound bank at unlock. It fetches an upcoming take as needed and rotates through available takes to limit repetition. The final five takes for each cue share an audio sprite, requested only as play reaches that portion of the rotation. The builder’s `--variations-only` flag regenerates the separately encoded alternates and `--sprites-only` regenerates both sprite formats.

Each style has ten pieces available through Settings. Two pieces have dedicated title and casting assignments. The remaining eight rotate in that style’s duel playlist. A track that fails in both formats is skipped for the rest of the session. [Night recordings and credits](ENCORES.md) · [Daytime recordings and credits](DAYTIME.md)

Fox, raven, hare, and badger each have an original synthesized focus motif in both styles. The short keyboard-like voices use a soft attack and one quiet room reflection. They require no sample download, and a shared cooldown prevents repeated pointer or keyboard events from stacking.

## Gothic foley and room ambience

The night mixes add low church-bell resonance, an opening door, and small metal mechanisms to the cover change and selected match cues. The daylight mixes use a drier paper rustle and smaller bell. The foley was trimmed, filtered, mixed beneath the original notes, and given short room reflections. Source assets are not bundled individually. Pixabay’s Content License restricts standalone distribution, so these mixes use CC0 recordings from Kenney, OpenGameArt, and Freesound. [Pixabay license](https://pixabay.com/service/terms/) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

- Kenney Vleugels, *RPG Audio*. Book flips 2 and 3, book opening, door opening 1, creak 3, metal click, and metal latch. [CC0 source pack](https://kenney.nl/assets/rpg-audio) · [OpenGameArt archive](https://opengameart.org/content/50-rpg-sound-effects)
- dsp9000, *Old Church Bell.wav*. The bell sits under the night cover change and victory cue, and appears occasionally in the night room mix. [Freesound 76405, CC0](https://freesound.org/people/dsp9000/sounds/76405/)
- PWL, *Bell dings/chimes*. The second chime colors the day cover, one daytime gem cue, and the room mix. [OpenGameArt, CC0](https://opengameart.org/content/bell-dingschimes)
- senorstudy, *Large Empty Church Hall*, and TSP-Talk, *Quiet Winter Night with Light Snow & Wind*. Their hall and air recordings form the night loop, with another soft air excerpt used as an occasional event. [Freesound 437285, CC0](https://freesound.org/people/senorstudy/sounds/437285/) · [Freesound 845502, CC0](https://freesound.org/people/TSP-Talk/sounds/845502/)
- Nox_Sound, *Ambiance_Fountain_Small_Loop_Stereo*, and Magnesus, *Forest birds – ambient seamless loop*. The fountain forms the day loop and a short bird excerpt plays occasionally. [Freesound 676173, CC0](https://freesound.org/people/Nox_Sound/sounds/676173/) · [Freesound 723913, CC0](https://freesound.org/people/Magnesus/sounds/723913/)

The room ambience starts quietly after the first gesture. Each lighting has three seamless beds and six occasional accents, for 18 environmental tracks across both styles. The room advances to its next bed after 45–75 seconds, using an eight-second crossfade. Alternate beds load when first needed, while the original continues playing. The first accent follows the room bed by 6–16 seconds. Subsequent accents are spaced 15–25 seconds apart and avoid immediate repeats. Accents continue on their own schedule across bed changes. [Additional room scenes and source credits](AMBIENCE.md)

The ambience fades across style changes and when the game pauses or the tab is hidden. The Ambience setting mutes room loops and accents independently of character sound and interface effects. A bed or accent that finishes loading after a theme change or pause cannot enter the new room.

The alternate loops use the CC0 recordings listed above, with circular crossfades at the seams, filtered stereo reflections, and room-matched playback levels.

| Asset stem | Room | Field recordings |
| --- | --- | --- |
| `ambience-night-bed-2` | Stone stairwell | senorstudy’s church room and TSP-Talk’s night air |
| `ambience-night-bed-3` | Moonlit garden wall | TSP-Talk’s night air and senorstudy’s church room |
| `ambience-day-bed-2` | Garden canopy | Magnesus’s birds and senorstudy’s church room |
| `ambience-day-bed-3` | Water under the colonnade | Nox_Sound’s fountain, Magnesus’s birds and senorstudy’s church room |

To rebuild, extract the listed Kenney originals into a source folder and save PWL’s second bell as `bell_ding2.wav`. Save the Freesound MP3 previews as `old-church-bell.mp3`, `church-room.mp3`, `night-air.mp3`, `fountain.mp3`, and `birds.mp3`. Run the following from the repository root. Omit `--gothic-only` to rebuild the complete sound bank.

```sh
python3 scripts/music-build.py --gothic-only --gothic PATH_TO_ROOM_SOURCES PATH_TO_CASINO_AUDIO VELOCITY_5_AUDIO_DIR
python3 scripts/music-ambience.py PATH_TO_ROOM_SOURCES
python3 scripts/music-ambience-beds.py PATH_TO_ROOM_SOURCES
```

## Scene balance and transition timing

Call `sound.stage('home' | 'cast' | 'table' | 'result')` once at the beginning of each scene entrance. Home, cast, and result settle around the half-second reveal. The table keeps music, room ambience, and ordinary interface cues lower through the three-second countdown, then raises their levels gradually. Animal motifs and throws remain in the foreground. They open a shallow, brief space in the music without interrupting the separate scene or soundtrack fades.

The day/night gesture may preload and start the destination soundtrack behind zero gain. The audio handover starts when the new palette takes effect. The outgoing piano fades for 0.86 seconds, the bridge starts at about 0.92 seconds, and the incoming piano begins to rise at 2.49 seconds. The bridge’s quiet tail fades beneath that entrance, and both fades settle at 3.6 seconds. A cold gesture goes straight to the destination with the same bridge and no outgoing track. If the new piano buffers past its entrance, it eases in from silence as soon as playback is ready.

Night piano receives a gentle treble shelf and a quiet stereo hall send, with early reflections and a diffuse tail under a second. Day piano keeps its direct presence. The night reflections pass through the same track fade as its dry signal, so neither night piano nor its hall tail crosses the central dip. The settings switch for effects also controls the bridge, independently of music.

`sound.previewAnimal(id)` voices the character card in either selection grid after 130 ms of mouse hover or keyboard focus. Leaving a card before the dwell cancels the preview. Activating a card, including a touch selection, requests the sound immediately. An activation within 850 ms of the same character's preview shares the existing sound. When changing characters, the previous recording fades over 140 ms and its pending decode is discarded if it arrives late. A quieter version of the character's original motif accompanies the randomly chosen recording.

`sound.whisper(id)` plays an optional two-second passive wildlife variation for the fox, raven, hare, or badger. Each animal sprite contains ten variants. Passive wildlife sits low in the room mix, with a quiet reflection and a shared cooldown. Recent foreground effects suppress it. The game skips optional sprites that are absent from the build.

Each character has two banks of ten takes, for 80 shared clips. Opus and MP3 encode the same performances. These are individual edits of field recordings, some taken from a common recording. [The badger and hare edit list](HARE-BADGER.md) identifies every source interval. The badger’s second bank follows small jaw movements with quiet feeding sounds. Its first bank supplies calls. The hare has feeding and movement sounds. Fox and raven use the ten shortest calls for quieter gestures, ranked by the time between 10% and 90% of each cut’s cumulative energy.

Passive whispers without a gesture have a shared 6.8-second cooldown. Spontaneous gestures wait for at least 9 seconds in the scene and 16 seconds since the last passive wildlife request. On those gestures the sample's energy centre is aligned to the leading movement of the head or muzzle. Each cue is checked again before playback and is dropped if the gesture is gone, the active portrait changed, the scene moved on, the audio is late or a louder cue needs space. The most recent take cannot repeat immediately. A bounded gain adjustment keeps variations close in level while preserving their natural contours.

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

[The accent score](../src/chimes.ts) adds short struck-metal partials for taking or losing control, a tie, gem settlement, heavy impact, full purification, each item, a granted die, the outcomes of a wager and a new round. Each cue has separate pitches, note spacing, damping and overtone balance by lighting mode. V1 uses the existing heavy-hit accent for large damage and adds distinct live accents for a granted die, a pass, a steal, and an emptied die. The shared effects bus handles muting, visibility, and attenuation. A change of initiative must last 185 ms before its cue, and repeated changes cannot retrigger that voice within 680 ms. A high-purity hit has both a stronger sampled transient and a longer resonant answer. An unclaimed gem has a softer descending figure.

On the first visit a browser may block audio until a gesture. A touch or keyboard activation while the progress rail is still on screen enables its rising four-step cue. The loading screen never requires this gesture. A fast load may complete silently. Do not initialize a second audio context.



## Load and transfer

The title waits for the orientation-specific opening and Vitrail covers, the enamel control sheet, and menu fonts, with a 3.5-second limit. After reveal, the app requests casting portraits, table and control textures, and the dice renderer unless the browser reports Data Saver. It does not initialize WebGL at that point.

The prelude prepares a single suspended audio context while the pictures and fonts load. The graph stays disconnected and media requests wait for a trusted gesture. If the browser requires a gesture to construct the context, the first gesture retries. The first valid gesture starts the selected piano track and its room loop if enabled. Gameplay, wildlife, and control samples load on demand. A day/night gesture can start the destination track for its handover. The piano's next-track preparation and the Ogive's delayed violin stem are separate from initial loading. Ogg Opus and MP3 are shipped as alternatives. Playback normally downloads one encoding per asset and tries MP3 if a supported Ogg file fails.

On iOS Safari, backgrounding can leave the audio context in an interrupted state. Returning to a visible tab or restoring the page from the back-forward cache attempts to resume it. If the browser requires user activation, the next playback gesture retries with the existing graph and score state.

The current tree ships 171 audio asset pairs and 23 WebPs. The piano tracks and violin stem account for about 63 MB of the roughly 68 MB encoded audio total across both formats. These are repository sizes. A single visit requests only the assets it uses.

## Score by scene

| Scene | Night | Day |
| --- | --- | --- |
| Title | Satie’s *Ogive No. 1* | *Vesper Waltz* |
| Casting | Satie’s *Sa Taille* | Mendelssohn’s *Folk Song*, Op. 53 No. 5 |
| Duel | Eight other night pieces | Eight other day pieces |

Each duel palette has its own shuffled rotation. All eight pieces play before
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
