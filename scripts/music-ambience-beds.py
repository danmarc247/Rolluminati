#!/usr/bin/env python3
"""Build four soft, seamless beds using the project's cached CC0 field recordings."""

import argparse
from array import array
import math
from pathlib import Path
import re
import subprocess
import tempfile
import wave


RATE = 24_000
OUT = Path(__file__).resolve().parents[1] / "public" / "audio"

# Source, start, duration, highpass, lowpass, gain, stereo orientation.
# Each asset is long enough to make successive passes feel natural.
BEDS = [
    ("night-bed-2", "Stone stairwell", 25, -35.6, "senorstudy and TSP-Talk", [
        ("church-room.mp3", 23, 30, 95, 1160, 1, False),
        ("night-air.mp3", 146, 30, 185, 1720, .74, True),
    ]),
    ("night-bed-3", "Moonlit garden wall", 30, -35.8, "TSP-Talk and senorstudy", [
        ("night-air.mp3", 253, 35, 205, 3120, 1, False),
        ("church-room.mp3", 7, 35, 160, 940, .64, True),
    ]),
    ("day-bed-2", "Garden canopy", 23, -34.5, "Magnesus and senorstudy", [
        ("birds.mp3", 0, 27, 445, 3410, 1, False),
        ("church-room.mp3", 18, 30, 240, 1900, .68, True),
    ]),
    ("day-bed-3", "Water under the colonnade", 23, -34.7, "Nox_Sound, Magnesus and senorstudy", [
        ("fountain.mp3", 0, 10, 290, 2230, 1, True),
        ("birds.mp3", 3, 24, 680, 2740, .22, False),
        ("church-room.mp3", 32, 27, 155, 1510, .55, False),
    ]),
]


def fold(signal, seconds):
    """Fold a tail into the head so the wrap preserves the local waveform."""
    frames = round(seconds * RATE)
    edge = 2 * frames
    result = signal[edge:-edge]
    tail = len(signal) - edge
    for frame in range(frames):
        blend = .5 - .5 * math.cos(math.pi * frame / frames)
        for channel in (0, 1):
            index = 2 * frame + channel
            result.append(signal[tail + index] * (1 - blend) + signal[index] * blend)
    return result


def layer(folder, source, start, duration, high, low, level, mirror, frames):
    data = subprocess.check_output([
        "ffmpeg", "-v", "error", "-ss", str(start), "-i", str(folder / source),
        "-t", str(duration), "-af", f"highpass=f={high},lowpass=f={low}",
        "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-",
    ])
    signal = array("f")
    signal.frombytes(data)
    if len(signal) < 6 * RATE:
        raise ValueError(f"{source} has too little audio for a continuous layer")
    signal = fold(signal, 1.8)
    if mirror:
        for i in range(0, len(signal), 2):
            signal[i], signal[i + 1] = signal[i + 1], signal[i]
    # Round off near-mic drops without flattening the whole field recording.
    rms = max(1e-8, math.sqrt(sum(value * value for value in signal) / len(signal)))
    softened = array("f", (4.5 * level * math.tanh(value / (4.5 * rms)) for value in signal))
    length = frames * 2
    return (softened * math.ceil(length / len(softened)))[:length]


def render(folder, stem, title, seconds, loudness, credits, layers):
    frames = round((seconds + 3) * RATE)
    signals = [layer(folder, *source, frames) for source in layers]
    bed = fold(array("f", map(sum, zip(*signals))), 3)
    # Circular early reflections keep the same room on both sides of the seam.
    room = array("f", bed)
    for delay, gain in [(0.063, .13), (.117, .085), (.183, .041)]:
        offset = 2 * round(delay * RATE)
        for i in range(len(room)):
            room[i] += bed[((i - offset) ^ 1) % len(bed)] * gain
    peak = 1 + max(map(abs, room))
    pcm = array("h", (round(value / peak * 32767) for value in room))
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp) / "room.wav"
        with wave.open(str(path), "wb") as file:
            file.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
            file.writeframes(pcm.tobytes())
        analysis = subprocess.run([
            "ffmpeg", "-hide_banner", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-",
        ], capture_output=True, text=True, check=True).stderr
        summary = analysis.rsplit("Integrated loudness:", 1)[-1]
        measured = float(re.search(r"I:\s+(-?[\d.]+) LUFS", summary).group(1))
        limit = float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", summary).group(1))
        # A constant gain preserves the loop seam and the bed's original dynamics.
        gain = min(loudness - measured, -18 - limit)
        for extension, options in [
            ("ogg", ["-c:a", "libopus", "-vbr", "on", "-b:a", "48k"]),
            ("mp3", ["-c:a", "libmp3lame", "-b:a", "64k"]),
        ]:
            subprocess.run([
                "ffmpeg", "-v", "error", "-y", "-i", str(path),
                "-af", f"volume={gain}dB", "-ar", str(RATE), *options,
                "-metadata", f"title={title}", "-metadata", f"comment=CC0 field recordings by {credits}; edited for Rolluminati.",
                str(OUT / f"ambience-{stem}.{extension}"),
            ], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, help="Cached sources listed in docs/AUDIO.md")
    folder = parser.parse_args().sources
    for bed in BEDS:
        render(folder, *bed)
