# Additional room ambience

Six short stereo scenes expand the quiet room accents. Each is a separate one-shot for the day or night ambience channel. Their opening and closing envelopes let the room bed continue underneath without a hard start or end.

| Asset stem | Scene | Length | Opus loudness |
| --- | --- | ---: | ---: |
| `ambience-night-4` | A bell beyond the cloister. A heavily filtered distant toll leaves a soft inharmonic resonance and a trace of stone-room air. | 7.6 s | −44.9 LUFS |
| `ambience-night-5` | Leaves in the passage. Several slow gusts carry a dry, quiet flutter across the stereo field. | 5.5 s | −48.1 LUFS |
| `ambience-night-6` | The gallery settles. A slowed creak sits over low timber resonances that die away in the hall. | 4.5 s | −49.8 LUFS |
| `ambience-day-4` | Brook behind the wall. A softened water wash carries short, irregular bubbles and reflected drops. | 6.6 s | −47.5 LUFS |
| `ambience-day-5` | Lime leaves in sunlight. Three light, quicker gusts travel across the upper canopy. | 5.4 s | −50.6 LUFS |
| `ambience-day-6` | Glass in the garden. Three irregular, inharmonic contacts hang briefly above the air. | 6.2 s | −46.1 LUFS |

Opus and MP3 exports use a 24 kHz source rate before encoding. FFmpeg measured −51.0 to −44.9 LUFS across both formats, with decoded true peaks at or below −33.7 dBTP. They sit within the existing short room accents’ range, toward its quieter end.

## Source recordings

The renderer synthesizes the air, leaves, bubbles, glass, timber modes, and extended bell resonance. It uses excerpts from these already-credited CC0 recordings for the remaining detail. Source files are fetched separately from the mixed assets.

- dsp9000, *Old Church Bell.wav*, saved as `old-church-bell.mp3`. The filtered toll starts after the original strike. [Freesound 76405](https://freesound.org/people/dsp9000/sounds/76405/)
- senorstudy, *Large Empty Church Hall*, saved as `church-room.mp3`. A section of room tone sits under the distant bell. [Freesound 437285](https://freesound.org/people/senorstudy/sounds/437285/)
- Kenney Vleugels, *RPG Audio*, `creak3.ogg`. The creak is stretched, damped, and placed in the stereo reflection model. [Kenney RPG Audio](https://kenney.nl/assets/rpg-audio)
- Nox_Sound, *Ambiance_Fountain_Small_Loop_Stereo*, saved as `fountain.mp3`. A filtered section supplies the water beneath the synthesized bubbles. [Freesound 676173](https://freesound.org/people/Nox_Sound/sounds/676173/)

## Render

Install NumPy and FFmpeg with `libopus` and `libmp3lame`. Put the four listed recordings in one directory and run the seeded renderer from the repository root.

```sh
python3 scripts/music-ambience-scenes.py PATH_TO_ROOM_SOURCES
```

The Opus encoder uses a 56 kbps VBR target. MP3 uses 64 kbps. File metadata carries the cue name and source credit.
