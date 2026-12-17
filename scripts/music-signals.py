"""Pack short original VSCO articulations into the inlined cold-signal bank."""

from array import array
from math import cos, pi
from pathlib import Path
import subprocess
import sys
import tempfile
import wave

RATE = 16000
SLOT = .64
KEYS = ("wood0", "wood1", "harp6", "pluck3", "cello5")
OUT = Path(__file__).resolve().parents[1] / "src" / "recorded-signals.mp3"


def extract(folder, key):
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(folder / f"{key}.wav"), "-t", "1.5",
        "-ar", str(RATE), "-ac", "1", "-f", "s16le", "-",
    ])
    samples = array("h")
    samples.frombytes(raw)
    if sys.byteorder != "little":
        samples.byteswap()
    peak = max(map(abs, samples))
    onset = next(index for index, value in enumerate(samples) if abs(value) > peak * .045)
    capacity = round(SLOT * RATE)
    take = samples[max(0, onset - round(.003 * RATE)):][:capacity - round(.02 * RATE)]
    fade = min(round(.13 * RATE), len(take) // 3)
    for index, value in enumerate(take):
        edge = min(1, index / 32, (len(take) - 1 - index) / fade)
        take[index] = round(value / peak * 26500 * (.5 - .5 * cos(pi * edge)))
    take.extend([0] * (capacity - len(take)))
    return take


def main(folder):
    with tempfile.TemporaryDirectory() as temp:
        raw = Path(temp) / "samples.wav"
        with wave.open(str(raw), "wb") as file:
            file.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            for key in KEYS:
                take = extract(folder, key)
                if sys.byteorder != "little":
                    take.byteswap()
                file.writeframes(take.tobytes())
        subprocess.run([
            "ffmpeg", "-v", "error", "-y", "-i", str(raw), "-c:a", "libmp3lame", "-b:a", "24k",
            "-metadata", "title=Rolluminati recorded signals",
            "-metadata", "comment=CC0 VSCO 2 CE log drums, harp, violin pizzicato and cello pizzicato",
            str(OUT),
        ], check=True)


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".cache/chamber"))
