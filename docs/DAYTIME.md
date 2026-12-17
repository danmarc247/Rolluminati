# Daytime playlist

These ten solo-piano recordings join the sampled Yamaha C5 performance of Rolluminati’s original “Vesper Waltz.” The set pairs less frequently programmed Romantic miniatures with three turn-of-the-century ragtime pieces. The performances retain the notes and repeats of the source MIDI, with adjusted tempi, light rubato, gently rolled chords, shaped damper tails, and short, quiet stereo reflections.

Mutopia marks all ten MIDI source editions as public domain. The credits below are the ones listed in the Mutopia catalogue. Each catalogue entry links to the score and MIDI.

| Files | Composition | Mutopia credit and source |
| --- | --- | --- |
| `elation` | Felix Mendelssohn, *Scherzo in E minor*, Op. 16 No. 2 | Andrew C. Norman · [Mutopia 1653](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1653) |
| `elation2` | Scott Joplin, *Peacherine Rag* | Antonio Palamà · [Mutopia 335](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=335) |
| `elation3` | Johannes Brahms, *Waltz No. 10*, Op. 39 | John Mamoun · [Mutopia 2164](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2164) |
| `elation4` | Pyotr Ilyich Tchaikovsky, *August (Harvest)*, Op. 37a No. 8 | Till Rettig · [Mutopia 803](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=803) |
| `elation5` | Edvard Grieg, *March of the Dwarfs*, Op. 54 No. 3 | Anonymous · [Mutopia 2014](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2014) |
| `elation6` | Felix Mendelssohn, *Folk Song*, Op. 53 No. 5 | Stelios Samelis · [Mutopia 592](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=592) |
| `elation7` | Scott Joplin, *Eugenia* | Jefferson dos Santos Felix · [Mutopia 496](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=496) |
| `elation8` | Franz Schubert, *Hungarian Melody*, D. 817 | Felix Braun · [Mutopia 758](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=758) |
| `elation9` | Scott Joplin and Scott Hayden, *Something Doing* | Benjamin Bloomfield · [Mutopia 1541](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1541) |
| `elation10` | Felix Mendelssohn, *Inquiétude*, Op. 19 No. 5 | Neil Puttock · [Mutopia 989](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=989) |

The recordings adapt Alexander Holm’s **Salamander Grand Piano V3** Yamaha C5 samples under Creative Commons Attribution 3.0 Unported. The renderer retimes and repitches individual samples from Jan Forst’s Ogg packaging of the velocity-5 and velocity-9 layers, shapes their releases, and adds room reflections. The Ogg Opus and MP3 files include composer, score credit, and sample license metadata. [Original sample library](https://github.com/sfzinstruments/SalamanderGrandPiano) · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) · [Ogg packaging](https://github.com/darosh/samples-piano)

The first nine pieces run for about 21 minutes 31 seconds. All 18 files were fully decoded with FFmpeg. The Opus versions measure −21.2 to −20.9 LUFS integrated, with true peaks at or below −4.9 dBTP. Inquiétude adds 3 minutes 3 seconds, at −21.2 LUFS in Opus and −21.7 LUFS in MP3, with true peaks of −6.7 and −6.2 dBTP.

Download each catalogue MIDI to a single directory and name it by score ID, for example `1653.mid`. Use the two Salamander `package/audio` directories and Python and FFmpeg dependencies described in [AUDIO.md](AUDIO.md). The renderer writes stereo Ogg Opus at a 72 kbps target and stereo MP3 at 112 kbps.

```sh
python3 scripts/music-daytime.py PATH_TO_MIDIS VELOCITY_5_AUDIO_DIR VELOCITY_9_AUDIO_DIR
python3 scripts/music-encores.py elation10 PATH_TO_INQUIETUDE_MIDI VELOCITY_5_AUDIO_DIR VELOCITY_9_AUDIO_DIR
```
