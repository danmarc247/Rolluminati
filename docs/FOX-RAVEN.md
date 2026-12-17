# Fox and raven movement sounds

The animal cues come from field recordings of red foxes and common ravens. There are two sprites per species and each sprite contains ten distinct takes at offsets `0, 2, 4, …, 18` seconds. The source phrases are shorter than a slot and each slot ends in silence.

| Files | Character | Species |
| --- | --- | --- |
| `public/audio/animal-0.ogg`, `public/audio/animal-0.mp3` | Renard | Red fox, *Vulpes vulpes* |
| `public/audio/animal-1.ogg`, `public/audio/animal-1.mp3` | Corbeau | Common raven, *Corvus corax* |
| `public/audio/animal-0-b.ogg`, `public/audio/animal-0-b.mp3` | Renard, second sprite | Red fox, *Vulpes vulpes* |
| `public/audio/animal-1-b.ogg`, `public/audio/animal-1-b.mp3` | Corbeau, second sprite | Common raven, *Corvus corax* |

## First sprite sources

| Source key | Recording and credit | Usage rights |
| --- | --- | --- |
| Fox Yellowstone | Shan Burson, National Park Service, recorded March 7, 2008. [Yellowstone sound library](https://www.nps.gov/yell/learn/photosmultimedia/sounds-redfox.htm) | U.S. public domain as NPS material. [NPS ownership policy](https://www.nps.gov/aboutus/disclaimer.htm) |
| Fox Orionid 1 and 2 | iNaturalist contributor orionid, December 2024. The take keys refer to sound records 1272444 and 1272445 in that order. [iNaturalist observation](https://www.inaturalist.org/observations/256136210) · [Media license metadata](https://api.inaturalist.org/v1/observations/256136210) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Fox Queens | César Andrés Castillo, recorded March 26, 2019. Sound record 33204. [iNaturalist observation](https://www.inaturalist.org/observations/21666273) · [Media license metadata](https://api.inaturalist.org/v1/observations/21666273) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Raven Teton | National Park Service, Grand Teton National Park. [Wikimedia Commons recording](https://commons.wikimedia.org/wiki/File:Common_Raven_Grand_Teton_National_Park.ogg) | U.S. public domain as NPS material. [NPS Sound Gallery](https://www.nps.gov/subjects/sound/gallery.htm) |
| Raven Yellowstone | David Restivo, National Park Service, recorded October 23, 2013. [Yellowstone sound library](https://www.nps.gov/yell/learn/photosmultimedia/sounds-raven.htm) · [Wikimedia Commons recording](https://commons.wikimedia.org/wiki/File:Yellowstone_sound_library_-_Common_Raven_-_001.mp3) | U.S. public domain as NPS material. [NPS ownership policy](https://www.nps.gov/aboutus/disclaimer.htm) |

## Edits and sample map

The recordings were downmixed to mono at 48 kHz, filtered to clean up low wind and high-frequency background noise, and trimmed around distinct calls. Each call has short edge fades and a quiet room tail using five reflections from 28 to 192 ms after the dry signal. The edited phrases start 18 ms into the slot and peak around −11 dBFS. The Ogg files use Opus at a 56 kbps target and the MP3 files use 80 kbps.

| Take | Sprite offset | Fox source interval in seconds | Raven source interval in seconds |
| --- | --- | --- | --- |
| 1 | 0 s | Fox Yellowstone, 0.620–1.220 | Raven Teton, 0.389–0.790 |
| 2 | 2 s | Fox Orionid 1, 7.840–8.730 | Raven Yellowstone, 3.880–4.280 |
| 3 | 4 s | Fox Yellowstone, 2.370–2.790 | Raven Teton, 1.675–2.130 |
| 4 | 6 s | Fox Orionid 2, 0.840–1.460 | Raven Yellowstone, 4.930–5.315 |
| 5 | 8 s | Fox Yellowstone, 4.205–4.690 | Raven Yellowstone, 5.690–6.090 |
| 6 | 10 s | Fox Orionid 1, 11.020–11.860 | Raven Teton, 3.405–3.825 |
| 7 | 12 s | Fox Orionid 2, 8.485–9.248 | Raven Yellowstone, 6.533–6.945 |
| 8 | 14 s | Fox Yellowstone, 7.595–8.155 | Raven Yellowstone, 7.339–7.760 |
| 9 | 16 s | Fox Orionid 2, 12.135–12.975 | Raven Teton, 4.470–4.915 |
| 10 | 18 s | Fox Queens, 13.940–14.445 | Raven Yellowstone, 8.447–8.845 |

## Second sprite sources

All six sound records are labeled [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) in iNaturalist’s sound-specific metadata.

| Source key | Recordist | Observation and media metadata |
| --- | --- | --- |
| Fox Gibraltar | ksgibraltar | Sound 2229029. [iNaturalist observation](https://www.inaturalist.org/observations/414223277) · [Media metadata](https://api.inaturalist.org/v1/observations/414223277) |
| Fox Brini | brini_byghan | Sound 2080814. [iNaturalist observation](https://www.inaturalist.org/observations/383421905) · [Media metadata](https://api.inaturalist.org/v1/observations/383421905) |
| Raven Swabluu | swabluu | Sound 2230737. [iNaturalist observation](https://www.inaturalist.org/observations/415003274) · [Media metadata](https://api.inaturalist.org/v1/observations/415003274) |
| Raven Pierce | elinpierce | Sound 2183404. [iNaturalist observation](https://www.inaturalist.org/observations/405563254) · [Media metadata](https://api.inaturalist.org/v1/observations/405563254) |
| Raven Kempf | valentinkempf | Sound 2185810. [iNaturalist observation](https://www.inaturalist.org/observations/406086529) · [Media metadata](https://api.inaturalist.org/v1/observations/406086529) |
| Raven Herzog | nikherzog | Sound 2207457. [iNaturalist observation](https://www.inaturalist.org/observations/410494603) · [Media metadata](https://api.inaturalist.org/v1/observations/410494603) |

| Take | Sprite offset | Fox source interval in seconds | Raven source interval in seconds |
| --- | --- | --- | --- |
| 1 | 0 s | Fox Gibraltar, 0.900–1.550 | Raven Swabluu, 0.265–1.120 |
| 2 | 2 s | Fox Brini, 3.804–4.360 | Raven Pierce, 5.122–5.480 |
| 3 | 4 s | Fox Gibraltar, 3.443–4.230 | Raven Kempf, 2.882–3.247 |
| 4 | 6 s | Fox Gibraltar, 4.458–5.200 | Raven Swabluu, 4.225–5.193 |
| 5 | 8 s | Fox Brini, 10.222–10.815 | Raven Pierce, 9.333–9.758 |
| 6 | 10 s | Fox Gibraltar, 6.562–7.043 | Raven Herzog, 3.637–4.433 |
| 7 | 12 s | Fox Gibraltar, 8.298–8.684 | Raven Pierce, 10.250–10.661 |
| 8 | 14 s | Fox Brini, 16.882–17.414 | Raven Swabluu, 6.322–6.768 |
| 9 | 16 s | Fox Gibraltar, 9.637–10.250 | Raven Kempf, 13.101–13.553 |
| 10 | 18 s | Fox Gibraltar, 10.815–11.305 | Raven Pierce, 17.736–18.212 |

## Verification

All eight files decoded to exactly 960,000 mono samples per file. After decoding, peaks across both formats ranged from −11.7 to −10.1 dBFS. Each slot contains at least 0.8 seconds of effective end silence. Use decoded sample offsets or seconds for playback. Container duration metadata can include encoder padding.
