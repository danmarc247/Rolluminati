#!/usr/bin/env python3
"""Build the two CC0 ambient beds and six occasional room accents."""
import argparse
from pathlib import Path
import subprocess

OUT = Path(__file__).resolve().parents[1] / "public" / "audio"
RATE = 24000


def render(folder, name, inputs, filters, quality):
    command = ["ffmpeg", "-v", "error", "-y"]
    for entry in inputs:
        command += ["-i", str(folder / entry)]
    command += ["-filter_complex", filters, "-ar", str(RATE), "-ac", "2"]
    for suffix, codec in (
        ("ogg", ["-c:a", "libopus", "-vbr", "constrained", "-b:a", "48k"]),
        ("mp3", ["-c:a", "libmp3lame", "-b:a", "64k"]),
    ):
        subprocess.run([*command, *codec, "-metadata", f"title=Rolluminati {name}",
                        "-metadata", f"comment={quality}", str(OUT / f"{name}.{suffix}")], check=True)


def bed(folder, name, sources, passes, length, credits):
    # Fold the end of each recording into its opening; the seam occurs at
    # matched points in the source rather than going to silence every loop.
    overlap = min(1.75, length*.14)
    layers = []
    for index, (high, low, level) in enumerate(passes):
        layers.append(
            f"[{index}:a]aformat=sample_rates={RATE}:channel_layouts=stereo,"
            f"highpass=f={high},lowpass=f={low},volume={level},"
            f"aecho=1:1:55|109|179:0.14|0.082|0.046,apad,"
            f"atrim=duration={length+overlap}[layer{index}]"
        )
    parts = "".join(f"[layer{index}]" for index in range(len(sources)))
    mix = (f"{parts}amix=inputs={len(sources)}:normalize=0,asplit[room][beginning];"
           f"[beginning]atrim=duration={overlap}[head];"
           f"[room][head]acrossfade=d={overlap}:c1=tri:c2=tri,atrim=start={overlap},asetpts=N/SR/TB")
    render(folder, name, sources, ";".join([*layers, mix]), credits)


def accent(folder, name, source, offset, length, high, low, level, credits):
    release = min(.63, length*.60)
    chain = (f"[0:a]atrim=start={offset}:duration={length},asetpts=N/SR/TB,"
             f"highpass=f={high},lowpass=f={low},volume={level},"
             f"afade=t=in:d={min(.18,length*.22)},afade=t=out:st={length-release}:d={release},"
             "aecho=1:1:51|96|174:0.14|0.10|0.05")
    render(folder, name, [source], chain, credits)


def main(folder):
    bed(folder, "ambience-night", ["church-room.mp3", "night-air.mp3"],
        [(108, 2300, .28), (135, 2500, .20)], 26,
        "CC0: senorstudy and TSP-Talk, Freesound; edited and mixed for Rolluminati.")
    bed(folder, "ambience-day", ["fountain.mp3"],
        [(180, 4750, 1.55)], 8.5,
        "CC0: fountain by Nox_Sound, Freesound; edited for Rolluminati.")
    accents = [
        ("night-1", "old-church-bell.mp3", .16, 2.75, 120, 1720, .17, "dsp9000, Freesound"),
        ("night-2", "doorOpen_1.ogg", .12, .66, 115, 1900, .069, "Kenney RPG Audio"),
        ("night-3", "night-air.mp3", 9.0, 3.75, 160, 2400, 1.35, "TSP-Talk, Freesound"),
        ("day-1", "birds.mp3", 4.8, 3.4, 385, 3400, .17, "Magnesus, Freesound"),
        ("day-2", "bookFlip2.ogg", 0, .39, 320, 4200, .24, "Kenney RPG Audio"),
        ("day-3", "bell_ding2.wav", .08, .89, 500, 4100, .083, "PWL, OpenGameArt"),
    ]
    for name, source, offset, duration, high, low, level, credits in accents:
        accent(folder, f"ambience-{name}", source,
               offset, duration, high, low, level, f"CC0: {credits}; edited for Rolluminati.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path)
    main(parser.parse_args().sources)
