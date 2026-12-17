#!/usr/bin/env python3
"""Build Settings latch sprites from the CC0 Kenney RPG archive and PWL bell."""
import argparse
from array import array
from dataclasses import dataclass
from functools import lru_cache
import math
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile

RATE = 48_000
SLICE = .8
FRAMES = round(SLICE * RATE)
OUTPUT = Path(__file__).resolve().parents[1] / "public" / "audio"
BELL = "bell_ding2.wav"


@dataclass(frozen=True)
class Layer:
    sample: str
    start: float
    length: float
    time: float
    pitch: int
    level: float
    pan: float


L = Layer
# Each bank proceeds from the two pulls to the two returns. Opening leads with
# the pin and hinge, while closing leads with the body and seats the pin last.
TAKES = {
    "night": (
        (
            L("metalLatch.ogg", .033, .101, .011, -4, .58, -.12),
            L("creak3.ogg", .058, .162, .045, -5, .25, .08),
            L("metalClick.ogg", .254, .081, .134, -4, .34, .15),
            L(BELL, .100, .325, .153, -7, .045, -.12),
        ),
        (
            L("metalClick.ogg", .081, .095, .014, -5, .57, .12),
            L("doorOpen_2.ogg", .038, .103, .041, -4, .31, -.09),
            L("metalLatch.ogg", .034, .110, .112, -5, .46, -.07),
            L(BELL, .107, .290, .133, -9, .044, .16),
        ),
        (
            L("bookOpen.ogg", .000, .084, .013, -3, .11, -.13),
            L("doorClose_1.ogg", .173, .158, .034, -5, .70, .04),
            L("metalLatch.ogg", .035, .097, .133, -4, .47, -.16),
            L(BELL, .103, .275, .145, -9, .045, .12),
        ),
        (
            L("doorClose_4.ogg", .092, .120, .024, -3, .68, -.07),
            L("metalClick.ogg", .251, .067, .110, -5, .38, .13),
            L("metalLatch.ogg", .043, .048, .154, -7, .17, -.08),
            L(BELL, .127, .265, .134, -7, .067, .10),
        ),
    ),
    "day": (
        (
            L("metalClick.ogg", .082, .073, .010, 3, .68, -.10),
            L("bookOpen.ogg", .013, .081, .043, 4, .25, .14),
            L("metalLatch.ogg", .035, .065, .090, 3, .40, .12),
            L(BELL, .098, .248, .110, 3, .047, -.12),
        ),
        (
            L("metalLatch.ogg", .031, .060, .012, 4, .72, .12),
            L("doorOpen_2.ogg", .039, .080, .036, 3, .20, -.04),
            L("metalClick.ogg", .256, .066, .098, 4, .49, -.15),
            L(BELL, .115, .238, .115, 5, .054, .15),
        ),
        (
            L("doorClose_2.ogg", .020, .123, .024, 4, .64, .09),
            L("metalClick.ogg", .254, .073, .113, 1, .49, -.14),
            L("bookOpen.ogg", .047, .056, .103, 1, .13, .15),
            L(BELL, .110, .218, .125, 3, .046, .14),
        ),
        (
            L("doorClose_3.ogg", .017, .102, .028, 5, .65, -.10),
            L("metalLatch.ogg", .035, .071, .122, 2, .44, .14),
            L("metalClick.ogg", .096, .039, .167, 3, .17, .01),
            L(BELL, .113, .218, .138, 1, .044, -.14),
        ),
    ),
}
ROOMS = {
    "night": ((.019, .13), (.043, .10), (.079, .065), (.122, .036),
              (.162, .023), (.231, .012), (.292, .008)),
    "day": ((.013, .10), (.032, .072), (.056, .042), (.083, .024),
            (.116, .012), (.159, .007)),
}
PEAK_DB = {"night": -17.5, "day": -18.0}


def read_samples(folder: Path, theme: str):
    highpass = 78 if theme == "night" else 140
    lowpass = 3100 if theme == "night" else 5300

    @lru_cache(maxsize=None)
    def read(name: str) -> array:
        if name == BELL:
            raw = (folder / name).read_bytes()
        else:
            with ZipFile(folder / "rpg.zip") as archive:
                raw = archive.read(f"OGG/{name}")
        pcm = array("f", subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", "-",
            "-af", f"highpass=f={highpass},lowpass=f={lowpass}",
            "-ar", str(RATE), "-ac", "1", "-f", "f32le", "-",
        ], input=raw))
        if sys.byteorder != "little":
            pcm.byteswap()
        return pcm

    return read


def render(folder: Path, theme: str) -> bytes:
    read = read_samples(folder, theme)
    sprite = array("f")
    for take, layers in enumerate(TAKES[theme]):
        dry = [[0.0] * FRAMES for _ in range(2)]
        for layer in layers:
            pcm = read(layer.sample)
            ratio = 2 ** (layer.pitch / 12)
            length = round(layer.length * RATE)
            source_start = layer.start * RATE
            dest_start = round(layer.time * RATE)
            attack = round((.016 if layer.sample == BELL else .004) * RATE)
            release = round(min(.087 if layer.sample == BELL else .040, layer.length / 2) * RATE)
            voice = []
            for index in range(length):
                point = source_start + ratio * index
                start = int(point)
                fraction = point - start
                sample = pcm[start] * (1 - fraction) + pcm[start + 1] * fraction
                fade = min(1.0, index / attack, (length - 1 - index) / release)
                voice.append(sample * (.5 - .5 * math.cos(math.pi * fade)))
            peak = max(map(abs, voice))
            if peak < .015:
                raise ValueError(f"{theme} source excerpt is unexpectedly quiet: {layer}")
            for channel, pan in enumerate((math.sqrt(.5 - .5 * layer.pan), math.sqrt(.5 + .5 * layer.pan))):
                scale = layer.level * pan / peak
                for index, value in enumerate(voice, start=dest_start):
                    dry[channel][index] += value * scale

        wet = [channel.copy() for channel in dry]
        for delay, gain in ROOMS[theme]:
            offset = round(delay * RATE)
            for channel in range(2):
                opposite = dry[1 - channel]
                for index in range(offset, FRAMES):
                    wet[channel][index] += opposite[index - offset] * gain

        peak = max(max(map(abs, channel)) for channel in wet)
        # Door bodies sustain longer than pin clicks. Leave the closing takes a
        # decibel lower so they do not seem to jump forward in the mix.
        peak_db = PEAK_DB[theme] - (1 if take >= 2 else 0)
        scale = 10 ** (peak_db / 20) / peak
        tail = round(.07 * RATE)
        for index in range(FRAMES):
            fade = max(0.0, min(1.0, (FRAMES - 1 - index) / tail))
            envelope = scale * (.5 - .5 * math.cos(math.pi * fade))
            sprite.extend((wet[0][index] * envelope, wet[1][index] * envelope))
    assert len(sprite) == len(TAKES[theme]) * FRAMES * 2
    if sys.byteorder != "little":
        sprite.byteswap()
    return sprite.tobytes()


def main(sources: Path) -> None:
    for theme in TAKES:
        pcm = render(sources, theme)
        for extension, codec in (
            ("ogg", ["-c:a", "libopus", "-vbr", "on", "-b:a", "72k", "-frame_duration", "10"]),
            ("mp3", ["-c:a", "libmp3lame", "-q:a", "7"]),
        ):
            subprocess.run([
                "ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2",
                "-i", "-", *codec, "-fflags", "+bitexact",
                "-metadata", f"title=Rolluminati {theme} Settings latch",
                "-metadata", "artist=Kenney Vleugels; PWL; Rolluminati",
                "-metadata", "comment=Four edited CC0 foley blends: open 0, open 1, close 0, close 1.",
                "-metadata", "license=https://creativecommons.org/publicdomain/zero/1.0/",
                str(OUTPUT / f"latch-{theme}.{extension}"),
            ], input=pcm, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, help="directory with rpg.zip and bell_ding2.wav")
    main(parser.parse_args().sources)
