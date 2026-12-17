"""Render the short piano/harp bridges and the sampled secondary signals."""

import argparse
from functools import lru_cache
from pathlib import Path
import subprocess

import numpy as np

RATE = 32000
OUT = Path(__file__).resolve().parents[1] / "public" / "audio"
VSCO = "CC0 VSCO 2 CE (Versilian Studios)"
CASINO = "CC0 Casino Audio (Kenney Vleugels)"
PIANO = "Salamander Grand Piano V3 (Alexander Holm, CC BY 3.0)"


@lru_cache(maxsize=32)
def load(path, offset=0, duration=3.6):
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-ss", str(offset), "-i", str(path),
        "-t", str(duration), "-f", "f32le", "-ac", "2", "-ar", str(RATE), "-",
    ])
    return np.frombuffer(raw, dtype="<f4").astype(float).reshape(-1, 2)


def frames(seconds):
    return round(seconds * RATE)


def db(decibels):
    return 10 ** (decibels / 20)


def room(length):
    return np.zeros((frames(length), 2))


def peak(audio):
    return max(1e-8, np.max(np.abs(audio)))


def fade(audio, rise, release):
    length = len(audio)
    axis = np.arange(length) / RATE
    edges = np.clip(np.minimum(axis / rise, (length / RATE - axis) / release), 0, 1)
    return audio * (np.sin(edges * np.pi / 2) ** 2)[:, None]


def band(audio, highpass, lowpass):
    f = np.fft.rfftfreq(len(audio), 1 / RATE)
    a = (1 - 1 / (1 + (f / highpass) ** 4)) / (1 + (f / lowpass) ** 6)
    return np.fft.irfft(np.fft.rfft(audio, axis=0) * a[:, None], n=len(audio), axis=0)


def place(mix, audio, at, level=1, pan=0):
    start = frames(at)
    length = min(len(audio), len(mix) - start)
    if length <= 0:
        return
    stereo = np.sqrt([1 - pan, 1 + pan])
    mix[start:start + length] += audio[:length] * level * stereo


def take(path, length, pitch=0, rise=.008, release=.15, high=130, low=4800):
    audio = load(path)
    onset = np.flatnonzero(np.max(np.abs(audio), axis=1) > peak(audio) * .022)
    if not len(onset):
        raise ValueError(f"No recorded event in {path}")
    samples = audio[max(0, onset[0] - frames(.003)):]
    indices = np.arange(frames(length)) * 2 ** (pitch / 12)
    audio = np.column_stack([
        np.interp(indices, np.arange(len(samples)), channel, right=0) for channel in samples.T
    ])
    audio = fade(band(audio, high, low), rise, release)
    return audio / peak(audio)


def reflect(mix, day, strength=1):
    tail = band(mix, 190, 3100 if day else 2450)
    result = mix.copy()
    for n, (delay, level) in enumerate([
        (.043, .21), (.079, .16), (.132, .13), (.206, .085), (.31, .052), (.47, .035),
    ]):
        place(result, tail[:, ::-1] if n % 2 else tail, delay * (.76 if day else 1.15), level * strength)
    return result


def encode(stem, audio, credits):
    if peak(audio) >= 1:
        raise ValueError(f"{stem} clips before encoding")
    for suffix, codec in [
        ("ogg", ["-c:a", "libopus", "-vbr", "on", "-b:a", "52k"]),
        ("mp3", ["-c:a", "libmp3lame", "-b:a", "64k"]),
    ]:
        subprocess.run([
            "ffmpeg", "-v", "error", "-y", "-ar", str(RATE), "-ac", "2", "-f", "f32le", "-i", "-",
            *codec, "-metadata", f"title=Rolluminati {stem}", "-metadata", f"comment={credits}",
            str(OUT / f"{stem}.{suffix}"),
        ], input=audio.astype("<f4").tobytes(), check=True)


def bridge(piano, vsco, day):
    mix = room(3.6)
    # The piano keeps the established motif and entrance times. Recorded
    # harp, pizzicato cello and soft violin support its separate attacks.
    if day:
        phrase = [("F#4",-1,.06,.82,.22,-.16), ("A4",-1,.19,.88,.25,.23),
                  ("C5",1,.36,1.02,.35,-.18), ("D#5",0,.54,1.15,.30,.23),
                  ("F#5",-1,.72,1.3,.29,-.10), ("A5",-1,.92,1.4,.235,.18)]
        plucks = [("harp5",2,.026,.64,.105,-.2), ("harp7",-1,.22,.85,.10,.26),
                  ("harp8",1,.397,1.05,.14,-.2), ("harp9",-1,.58,1.12,.13,.26),
                  ("harp9",1,.78,1.21,.11,-.26), ("harp9",4,1.0,1.28,.085,.29),
                  ("cello0",3,.09,.75,.062,.1)]
    else:
        phrase = [("C5",1,.41,1.05,.36,.15), ("A5",-1,.74,.96,.29,-.22),
                  ("F#5",-1,1.07,.97,.25,.24), ("D#5",0,1.54,.87,.21,-.19)]
        plucks = [("cello0",4,.082,.92,.16,-.13), ("harp6",0,.29,.88,.12,.27),
                  ("harp8",1,.438,1.17,.145,-.31), ("harp9",4,.81,1.02,.109,.21),
                  ("violin5",1,1.13,1.32,.081,-.32), ("harp9",-1,1.57,1.31,.10,.24)]
        incoming = take(vsco / "harp8.wav", .54, 1, high=390, low=2850)[::-1]
        place(mix, fade(incoming, .2, .07), .005, .044, -.35)
    for key, semitones, at, length, level, pan in phrase:
        sample = take(piano / f"{key}v5.ogg", length, semitones, .012, length * .47)
        place(mix, sample, at, level, pan)
    for key, semitones, at, length, level, pan in plucks:
        sample = take(vsco / f"{key}.wav", length, semitones, .02, length * .45)
        place(mix, sample, at, level, pan)
    mix = fade(reflect(mix, day), .018, .43)
    encode("daybreak" if day else "eclipse", mix * db(-20.2 if day else -17) / peak(mix),
           f"{PIANO}, {VSCO}. Sample-only piano and harp arrangement with stereo reflections.")


def click(vsco, day, index):
    # Small changes of weight and hand position across distinct pairs of
    # low and high log-drum recordings.
    rng = np.random.default_rng(5500 + 29 * index + 270 * int(day))
    mix = room(.29)
    lead = "wood1" if (index % 3 != 1) == day else "wood0"
    tail = "wood0" if lead == "wood1" else "wood1"
    place(mix, take(vsco / f"{lead}.wav", .14, rng.uniform(-1.3, 1.4) + (1.7 if day else -1.6),
                    .004, .056, 245, 3800), .002, .25, rng.uniform(-.22, .22))
    if index % 3 != 0:
        place(mix, take(vsco / f"{tail}.wav", .12, rng.uniform(-3, 1), .004, .052, 260, 3420),
              rng.uniform(.026, .057), .071 + .018 * (index % 3), rng.uniform(-.3, .3))
    mix = fade(reflect(mix, day, .5), .004, .026)
    return mix * db(-17 + rng.uniform(-.9, .65)) / peak(mix)


def throws(theme, index):
    bank, slot = divmod(index * 3, 7)
    roll = load(OUT / f"dice-{theme}-{1 + bank}.ogg", slot * .92, .73)
    if len(roll) < frames(.73):
        raise ValueError("A secondary throw exceeds its source sprite")
    roll = fade(roll, .005, .06)
    return roll * db(-14.6 if index == 1 else -12.8) / peak(roll)


def families(vsco):
    for day, theme in enumerate(("night", "day")):
        prefix = "day-" if day else ""
        clicks = [click(vsco, day, index) for index in range(9)]
        for label, clip in zip(("", "-2", "-3", "-4"), clicks):
            encode(f"{prefix}click{label}", clip, f"{VSCO}, edited low and high log drum contacts.")
        encode(f"{prefix}click-takes", np.concatenate(clicks[4:]), f"{VSCO}, five log drum contacts.")
        dice = [throws(theme, index) for index in range(10)]
        for label, clip in zip(("", "-soft", "-2", "-3", "-4"), dice):
            encode(f"{prefix}throw{label}", clip, f"{CASINO}, excerpt from the recorded dice banks.")
        encode(f"{prefix}throw-takes", np.concatenate(dice[5:]), f"{CASINO}, five recorded dice throws.")


def incidental(vsco, sources):
    night = room(7.6)
    hall = band(load(sources / "church-room.mp3", 5.2, 6), 115, 770)
    place(night, fade(hall, 1, 1.1) / peak(hall), .26, .075)
    bell = take(sources / "old-church-bell.mp3", 4.65, -2, .27, 1.54, 160, 900)
    place(night, bell, .5, .61, -.24)
    place(night, take(vsco / "gong1.wav", 3.5, 0, .39, 1.4, 145, 740), 1.21, .075, .18)
    night = fade(reflect(night, False, 1.2), .3, .76)
    encode("ambience-night-4", night * db(-35) / peak(night),
           f"CC0 original church bell by dsp9000 and room by senorstudy, with {VSCO} gong.")
    day = room(6.2)
    for key, at, rise, pan, level in [
        ("harp8", 1.13, .021, -.35, .59), ("bell3", 1.69, .058, -.18, .18),
        ("harp9", 3.56, .023, .34, .41),
    ]:
        length = 1.98 if key.startswith("harp") else 1.14
        sample = take(vsco / f"{key}.wav", length, 0, rise, .63, 340, 2860)
        place(day, sample, at, level, pan)
    day = fade(reflect(day, True, 1.4), .3, .76)
    encode("ambience-day-6", day * db(-35) / peak(day), f"{VSCO} recorded harp and a Nepalese bell.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("piano", type=Path, help="Salamander velocity-5 package/audio directory")
    parser.add_argument("room", type=Path, help="CC0 source directory used by music-ambience.py")
    parser.add_argument("--vsco", type=Path, default=Path(".cache/chamber"))
    args = parser.parse_args()
    for day in (False, True):
        bridge(args.piano, args.vsco, day)
    families(args.vsco)
    incidental(args.vsco, args.room)
