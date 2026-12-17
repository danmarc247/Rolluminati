# Additional room ambience

Eight short stereo scenes expand the quiet room accents. Each is a separate one-shot for the day or night ambience channel. Their opening and closing envelopes let the room bed continue underneath without a hard start or end.

| Asset stem | Scene | Length | Opus loudness |
| --- | --- | ---: | ---: |
| `ambience-night-4` | A bell beyond the cloister. Recorded church bell and gong with a little stone-room air. | 7.6 s | −46.4 LUFS |
| `ambience-night-5` | Leaves in the passage. Several slow gusts carry a dry, quiet flutter across the stereo field. | 5.5 s | −48.1 LUFS |
| `ambience-night-6` | The gallery settles. A slowed creak sits over low timber resonances that die away in the hall. | 4.5 s | −49.8 LUFS |
| `ambience-day-4` | Brook behind the wall. A softened water wash carries short, irregular bubbles and reflected drops. | 6.6 s | −47.5 LUFS |
| `ambience-day-5` | Lime leaves in sunlight. Three light, quicker gusts travel across the upper canopy. | 5.4 s | −50.6 LUFS |
| `ambience-day-6` | Harp beyond the colonnade. Two recorded harp notes and a distant small bell. | 6.2 s | −48.9 LUFS |
| `ambience-night-7` | Pages in the reading room. Two quiet page turns over distant stone-room air. | 4.2 s | −56.8 LUFS |
| `ambience-day-7` | The terrace fountain. Soft water with a brief wash of garden birds. | 5.3 s | −52.6 LUFS |

The six environmental textures render from 24 kHz masters. The recorded bell and harp accents render from 32 kHz masters. Their Opus true peaks are about −35 dBTP.

## Source recordings

The room texture renderer shapes air, leaves, bubbles, and timber resonances around the recorded creak and fountain. The musical accents use recordings throughout. The sources are CC0.

- dsp9000, *Old Church Bell.wav*, saved as `old-church-bell.mp3`. The recorded toll is softened and pitched slightly down. [Freesound 76405](https://freesound.org/people/dsp9000/sounds/76405/)
- senorstudy, *Large Empty Church Hall*, saved as `church-room.mp3`. Sections of room tone sit under the distant bell and folio. [Freesound 437285](https://freesound.org/people/senorstudy/sounds/437285/)
- Versilian Studios, *VSCO 2 Community Edition*. The recorded gong supports the night bell. The day accent uses recordings of harp and a Nepalese bell. [VSCO Community Edition](https://versilian-studios.com/vsco-community/)
- Kenney Vleugels, *RPG Audio*, `creak3.ogg`, `bookFlip2.ogg` and `bookFlip3.ogg`. The folio uses edited page turns. The creak is stretched, damped, and placed in the stereo reflection model. [Kenney RPG Audio](https://kenney.nl/assets/rpg-audio)
- Nox_Sound, *Ambiance_Fountain_Small_Loop_Stereo*, saved as `fountain.mp3`. Filtered sections supply the water beneath the synthesized bubbles and the terrace wash. [Freesound 676173](https://freesound.org/people/Nox_Sound/sounds/676173/)
- Magnesus, *Forest birds – ambient seamless loop*, saved as `birds.mp3`. A filtered section accompanies the terrace water. [Freesound 723913](https://freesound.org/people/Magnesus/sounds/723913/)

## Render

Install NumPy and FFmpeg with `libopus` and `libmp3lame`. Put the listed recordings in one directory and run the seeded renderer from the repository root.

```sh
python3 scripts/music-ambience-scenes.py PATH_TO_ROOM_SOURCES
python3 scripts/music-jingles.py VELOCITY_5_AUDIO_DIR PATH_TO_ROOM_SOURCES
```

The room-texture Opus encoder uses a 56 kbps VBR target and the recorded accents use 52 kbps. MP3 uses 64 kbps. File metadata carries the cue name and source credit.
