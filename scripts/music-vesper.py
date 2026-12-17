#!/usr/bin/env python3
"""Arrange and perform the original Vesper Waltz with Salamander piano samples."""
import argparse
from dataclasses import dataclass
from functools import lru_cache
import json
import math
from pathlib import Path
import random
import re
import subprocess

import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parents[1] / "public" / "audio"

# Each melody cell is one measure of six eighth notes. Lowercase marks the
# next octave, and durations are entered after their notes.
A = """
A2 c1 B1 A2 | E3 F1 G#2 | A2 E2 C2 | D4 E2 |
F2 A2 d2 | c3 B1 A2 | G#2 B1 A1 G#2 | E4 G#2 |
A2 c1 B1 A2 | E3 F1 A2 | B2 d1 c1 B2 | G2 B2 e2 |
e3 d1 c2 | B2 c2 A2 | G#2 F2 E2 | A6
"""
B = """
G2 c1 d1 e2 | g3 e1 d2 | c2 B1 c1 A2 | G4 E2 |
F2 A1 c1 e2 | d3 c1 B2 | A2 G1 A1 F2 | G4 G2 |
G2 c1 d1 e2 | g3 a1 g2 | f2 e1 d1 c2 | e3 d1 B2 |
c2 A1 c1 f2 | e3 d1 c2 | B2 A1 G#1 B2 | A6
"""
C = """
A2 d2 f2 | a3 g1 f2 | e2 d1 e1 c#2 | A4 c#2 |
d2 a2 f2 | e3 d1 c2 | B2 g2 f2 | e4 A2 |
a2 f1 d1 a2 | g3 e1 c2 | f2 d1 A1 F2 | E2 G#2 B2 |
c2 e2 a2 | g#3 f1 e2 | B2 c1 B1 G#2 | A6
"""
D = """
A2 c1 B1 A2 | E3 F1 G#2 | A2 c2 e2 | d4 E2 |
F2 A2 d2 | c3 B1 A2 | G#2 B1 A1 G#2 | E4 G#2 |
e2 a1 g1 e2 | c3 B1 A2 | d2 f1 e1 d2 | B2 G#2 E2 |
A2 c1 e1 g2 | f3 d1 B2 | c2 B2 G#2 | A6
"""
HARMONY = {
    "Am": (45, 52, (57, 60, 64)), "Am/C": (48, 55, (57, 60, 64)),
    "E7": (40, 47, (56, 59, 62, 64)), "Dm": (38, 45, (57, 62, 65)),
    "Dm/F": (41, 48, (57, 62, 65)), "F": (41, 48, (57, 60, 65)),
    "G7": (43, 50, (55, 59, 62, 65)), "C": (48, 55, (55, 60, 64)),
    "C/E": (40, 47, (55, 60, 64)), "Em": (40, 47, (55, 59, 64)),
    "A7": (45, 52, (55, 57, 61, 64)), "Bb": (46, 53, (57, 62, 65)),
    "Bø": (47, 53, (57, 62, 65)),
}
CHORDS = (
    "Am E7 Am Dm Dm/F Am/C E7 E7 Am Am/C Bø G7 C Dm E7 Am",
    "C C/E F C F G7 Dm G7 C C/E Dm Em F C/E E7 Am",
    "Dm Bb A7 A7 Dm Am/C G7 E7 Dm C Bb E7 Am E7 E7 Am",
    "Am E7 Am Dm Dm/F Am/C E7 E7 Am C Bø E7 Am Dm E7 Am",
)
PITCH = {"C": 60, "D": 62, "E": 64, "F": 65, "G": 67, "A": 69, "B": 71}



@dataclass(frozen=True)
class Note:
    onset: float
    held: float
    key: int
    touch: float


def score():
    musician = random.Random(1905)
    notes = []
    time = 0.045
    for section, (melody, harmony) in enumerate(zip((A, B, C, D), CHORDS, strict=True)):
        bars = zip(melody.strip().split("|"), harmony.split(), strict=True)
        for bar, (cell, chord) in enumerate(bars):
            beat = (0.512, 0.495, 0.526, 0.507)[section]
            beat *= 1 + .021*math.cos(bar*math.pi/4) + .011*math.sin(bar*math.pi/3)
            if bar in (7, 15):
                beat *= 1.075 if bar == 7 else 1.145
            if section == 3 and bar >= 13:
                beat *= (1.055, 1.10, 1.21)[bar-13]

            contour = .044*math.sin((bar % 8)*math.pi/8)
            root, fifth, voicing = HARMONY[chord]
            bass = fifth if bar % 8 == 3 else root
            notes.append(Note(time, beat*1.23, bass, .37 + contour))
            if bar in (0, 4, 8, 12) and (section != 0 or bar != 0):
                notes.append(Note(time+.013, beat*.91, bass+12, .24 + contour*.5))

            elapsed = 0
            phrase = []
            tokens = cell.split()
            assert sum(int(token[-1]) for token in tokens) == 6
            for index, token in enumerate(tokens):
                key = PITCH[token[0].upper()] + (12 if token[0].islower() else 0) + ("#" in token)
                length = int(token[-1]) * beat/2
                touch = (.54, .58, .55, .565)[section] + contour
                if index == 0:
                    touch += .024
                if bar % 8 == 7:
                    touch -= .07
                if index == len(tokens)-1 and len(tokens) > 2:
                    touch -= .04
                onset = time + elapsed + musician.uniform(.007, .019)
                held = length*(.93 if len(tokens) != 4 else .86)
                note = Note(onset, held, key, touch + musician.uniform(-.026, .026))
                phrase.append(note)
                notes.append(note)
                elapsed += length

            for pulse in (1, 2):
                at = time + beat*pulse + (.023 if pulse == 1 else -.012)
                if section == 3 and bar == 15:
                    voicing = (45, 52, 57, 60, 64) if pulse == 1 else ()
                elif section == 1 and bar % 4 == 2 and pulse == 2:
                    voicing = (*voicing[:-1], voicing[-1]+12)
                for index, key in enumerate(voicing):
                    if any(note.key == key and note.onset-.07 < at < note.onset + note.held for note in phrase):
                        continue
                    length = beat * (.69 if pulse == 1 else .48)
                    if section == 3 and bar == 15:
                        length = 1.18
                    touch = (.235 if pulse == 1 else .194) + contour + musician.uniform(-.023, .023)
                    notes.append(Note(at + index*(.021 if bar % 8 == 7 else .010), length, key, touch))

            if section in (1, 2, 3) and bar % 4 in (0, 1):
                inner = HARMONY[chord][2][(bar+1) % len(HARMONY[chord][2])]
                onset = time + beat*1.51
                if all(abs(note.key-inner) > 1 or not note.onset < onset < note.onset+note.held for note in phrase):
                    notes.append(Note(onset, beat*.85, inner, .215 + contour))

            time += 3*beat
    return notes, time


def perform(folders):
    @lru_cache(maxsize=64)
    def sample(root, layer):
        pitch = {0: "C", 3: "D#", 6: "F#", 9: "A"}[root % 12]
        file = folders[layer] / f"{pitch}{root//12-1}v{layer}.ogg"
        signal = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(file), "-t", "5",
            "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-",
        ])
        return np.frombuffer(signal, dtype="<f4").reshape((-1, 2))

    notes, duration = score()
    dry = np.zeros((round((duration + 1.66)*RATE), 2), dtype=np.float32)
    for note in notes:
        layer = 9 if note.touch > .53 else 5
        root = min(108, max(21, round(note.key/3)*3))
        wave = sample(root, layer)
        ratio = 2 ** ((note.key-root)/12)
        start = round(note.onset*RATE)
        # Natural undamped string decay continues until the note is released.
        damper = .105 + min(note.held, .65)*.20 + max(0, 52-note.key)*.0042
        if note.onset > duration - 1.45:
            damper += .14
        frames = min(round((note.held + damper*5)*RATE), int((len(wave)-2)/ratio), len(dry)-start)
        indices = np.arange(frames)*ratio
        frame = indices.astype(int)
        fractional = (indices-frame)[:, None]
        voice = wave[frame]*(1-fractional) + wave[frame+1]*fractional
        time = np.arange(frames)/RATE
        envelope = np.exp(-np.maximum(0, time-note.held)/damper)
        gain = (.13 + note.touch*1.18) * (.75 if layer == 9 else 1)
        dry[start:start+frames] += voice * envelope[:, None] * gain

    # Early stereo room reflections, followed by a short and quieter tail.
    piano = dry.copy()
    for delay, gain, cross in (
        (.023, .074, True), (.041, .049, False), (.068, .040, True), (.098, .031, False),
        (.143, .024, True), (.197, .018, False), (.262, .014, True), (.351, .009, False),
        (.468, .006, True), (.598, .004, False), (.745, .0025, True),
    ):
        frames = round(delay*RATE)
        reflection = dry[:-frames, ::-1] if cross else dry[:-frames]
        piano[frames:] += reflection * gain
    fade = round(.46*RATE)
    piano[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return piano


def encode(piano):
    raw = ["-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-"]
    probe = subprocess.run(
        ["ffmpeg", "-hide_banner", *raw, "-af", "loudnorm=I=-21.2:TP=-4.8:LRA=11:print_format=json",
         "-f", "null", "-"],
        input=piano.astype("<f4").tobytes(), stderr=subprocess.PIPE, check=True,
    )
    report = re.search(rb'\{[^{}]*"input_i"\s*:[^{}]+\}', probe.stderr)
    if report is None:
        raise ValueError(f"FFmpeg did not return loudness measurements:\n{probe.stderr.decode()}")
    meter = json.loads(report.group())
    # Constant gain keeps the full shape of the performance and room decay.
    adjust = min(-21.2-float(meter["input_i"]), -4.8-float(meter["input_tp"]))
    master = (piano * 10**(adjust/20)).astype("<f4").tobytes()
    for extension, codec in (
        ("ogg", ["-c:a", "libopus", "-vbr", "constrained", "-b:a", "72k"]),
        ("mp3", ["-c:a", "libmp3lame", "-b:a", "112k"]),
    ):
        subprocess.run(["ffmpeg", "-v", "error", "-y", *raw, *codec, "-fflags", "+bitexact",
                        "-metadata", "title=Vesper Waltz", "-metadata", "composer=Rolluminati",
                        "-metadata", "license=https://creativecommons.org/licenses/by/3.0/",
                        "-metadata", "comment=Original Rolluminati score arranged for sampled piano. "
                        "Alexander Holm's Salamander Grand Piano V3 (CC BY 3.0). "
                        "Samples retimed, repitched, voiced and mixed with short room reflections.",
                        str(OUT / f"vesper-waltz.{extension}")], input=master, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("velocity5", type=Path)
    parser.add_argument("velocity9", type=Path)
    args = parser.parse_args()
    encode(perform({5: args.velocity5, 9: args.velocity9}))
