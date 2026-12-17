#!/usr/bin/env python3
"""Render piano encores from Mutopia MIDI and Salamander piano samples."""

import argparse
from collections import defaultdict, deque
from functools import lru_cache
from pathlib import Path
import random
import re
import subprocess
import tempfile

from mido import MidiFile
import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parents[1] / "public" / "audio"
SAMPLES = "Alexander Holm, Salamander Grand Piano V3 (CC BY 3.0, https://creativecommons.org/licenses/by/3.0/)."
BY = "https://creativecommons.org/licenses/by/3.0/"
BY_SA = "https://creativecommons.org/licenses/by-sa/4.0/"


def night_piece(title, composer, contributor, source_id, speed, pulse, touch,
                release=.30, melody_staves=(1,), share_alike=False):
    license_name = "CC BY-SA 4.0" if share_alike else "public domain"
    return {
        "title": title,
        "composer": composer,
        "credits": f"MIDI by {contributor}, Mutopia Project {source_id} ({license_name}).",
        "source": f"https://www.mutopiaproject.org/cgibin/piece-info.cgi?id={source_id}",
        "license": BY_SA if share_alike else BY,
        "speed": speed,
        "pulse": pulse,
        "touch": touch,
        "release": release,
        "melody_staves": melody_staves,
    }


TRACKS = {
    "nocturne10": night_piece(
        "Old French Song, Op. 39 No. 16", "Pyotr Ilyich Tchaikovsky", "David McNamara",
        2080, .87, 2, [(0, .31), (.24, .43), (.50, .33), (.70, .48), (1, .24)], .39,
    ),
    "elation10": night_piece(
        "Inquiétude, Op. 19 No. 5", "Felix Mendelssohn", "Neil Puttock",
        989, .35, 3, [(0, .39), (.22, .50), (.46, .42), (.64, .54), (.79, .46), (1, .30)], .28,
    ) | {"loudness": -21.2},
    "nocturne": night_piece(
        "Gnossienne No. 2", "Erik Satie", "Frédéric Duperray", 2130, .85, 1.5,
        [(0, .31), (.20, .41), (.36, .34), (.62, .46), (.74, .36), (1, .24)], .39, share_alike=True,
    ),
    "nocturne2": night_piece(
        "Sa Taille (Trois Valses distinguées)", "Erik Satie", "Knute Snortum", 2021, 1.29, 3,
        [(0, .30), (.18, .44), (.40, .37), (.59, .50), (.77, .39), (1, .25)], .32, share_alike=True,
    ),
    "nocturne3": night_piece(
        "Enfantillages pittoresques", "Erik Satie", "Frédéric Duperray", 2132, .92, 2,
        [(0, .31), (.11, .38), (.24, .26), (.29, .41), (.53, .28),
         (.59, .37), (.76, .47), (.86, .39), (1, .24)], .32, (2, 4, 6), True,
    ),
    "nocturne4": night_piece(
        "Romanze in F-sharp major, Op. 28 No. 2", "Robert Schumann", "Rune Zedeler", 314, 1.03, 1.5,
        [(0, .30), (.22, .43), (.45, .49), (.57, .41), (.72, .43), (.89, .35), (1, .23)], .37, (1, 2),
    ),
    "nocturne5": night_piece(
        "Prelude in C-sharp minor, Op. 45", "Frédéric Chopin", "Keith O’Hara", 1776, 1.10, 4,
        [(0, .28), (.14, .43), (.32, .35), (.54, .58), (.71, .47), (.84, .51), (1, .21)], .37,
    ),
    "nocturne6": night_piece(
        "Album Leaf in E minor, Op. 12 No. 7", "Edvard Grieg", "Knute Snortum", 2194, 1.15, 2,
        [(0, .35), (.18, .42), (.39, .33), (.58, .54), (.73, .43), (1, .24)], .29, share_alike=True,
    ),
    "nocturne7": night_piece(
        "Song Without Words, Op. 85 No. 1", "Felix Mendelssohn", "Ryan Prince", 1744, 1.07, 2,
        [(0, .33), (.26, .44), (.42, .35), (.58, .53), (.78, .45), (1, .25)], .32,
    ),
    "nocturne8": night_piece(
        "Prelude in C major, Op. 11 No. 1", "Alexander Scriabin", "Keith O’Hara", 1779, 1.21, 4,
        [(0, .26), (.14, .40), (.31, .45), (.47, .36), (.64, .48), (.82, .60), (.95, .65), (1, .42)], .30,
    ),
    "nocturne9": night_piece(
        "Impromptu in A-flat major, D. 935 No. 2", "Franz Schubert", "Ph. Raynaud", 1195, .92, 3,
        [(0, .31), (.19, .40), (.32, .34), (.46, .51), (.59, .54), (.72, .37), (.89, .41), (1, .24)], .33,
    ),
}



def read_notes(midi):
    for staff, track in enumerate(midi.tracks):
        tick = 0
        expression = 95
        down = defaultdict(deque)
        for event in track:
            tick += event.time
            if event.type == "control_change" and event.control == 7:
                expression = event.value
            if event.type == "note_on" and event.velocity:
                down[event.channel, event.note].append((tick, expression))
            elif event.type in ("note_off", "note_on"):
                active = down[event.channel, event.note]
                # Some MIDI exports include duplicate release messages.
                if active:
                    begin, dynamic = active.popleft()
                    yield begin, tick, staff, event.note, dynamic
        if any(down.values()):
            raise ValueError(f"MIDI staff {staff} has unreleased notes")


def render(midi_path, samples, settings):
    midi = MidiFile(midi_path)
    notes = sorted(read_notes(midi))
    ticks = np.arange(max(end for _, end, _, _, _ in notes) + 1)
    beats = ticks / midi.ticks_per_beat
    phrase = beats / beats[-1]
    tempo = np.full(len(ticks), .5)
    for track in midi.tracks:
        tick = 0
        for event in track:
            tick += event.time
            if event.type == "set_tempo":
                tempo[tick:] = event.tempo / 1e6
    rubato = np.interp(phrase, (0, .16, .40, .62, .83, .97, 1), (1.01, .98, 1.01, .98, 1, 1.06, 1.24))
    tempo *= settings["speed"] * rubato
    pulse = np.cos(beats * 2 * np.pi / settings["pulse"])
    tempo *= 1 + .022 * pulse
    timeline = np.insert(np.cumsum(tempo[:-1] / midi.ticks_per_beat), 0, 0)
    touch = np.interp(phrase, *zip(*settings["touch"]))

    recording = np.zeros((round((timeline[-1] + 2.8) * RATE), 2), dtype=np.float32)
    rng = random.Random(1847)
    chords = defaultdict(set)
    for begin, _, staff, key, _ in notes:
        chords[begin, staff].add(key)

    @lru_cache(maxsize=None)
    def sample(root, layer):
        pitch = {0: "C", 3: "D#", 6: "F#", 9: "A"}[root % 12]
        file = samples[layer] / f"{pitch}{root // 12 - 1}v{layer}.ogg"
        decoded = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(file), "-t", "8",
            "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-",
        ])
        return np.frombuffer(decoded, dtype="<f4").reshape((-1, 2))

    for tick, end, staff, key, expression in notes:
        chord = sorted(chords[tick, staff])
        stagger = .003 * chord.index(key) if len(chord) > 2 else 0
        start = round((timeline[tick] + .065 + stagger + rng.uniform(-.003, .003)) * RATE)
        held = timeline[end] - timeline[tick]
        strength = touch[tick] * (.82 + expression / 535) + rng.uniform(-.025, .025)
        is_melody_staff = staff in settings["melody_staves"]
        if is_melody_staff and key == chord[-1] and key >= 57:
            strength += .105
        elif not is_melody_staff or key < 52:
            strength *= .59 if key >= 48 else .75
        layer = 9 if strength > .58 else 5
        root = min(108, max(21, round(key / 3) * 3))
        wave = sample(root, layer)
        ratio = 2 ** ((key - root) / 12)
        release = settings["release"] + (.18 if key < 48 else 0)
        frames = min(round((held + release * 4) * RATE), int((len(wave) - 2) / ratio),
                     len(recording) - start)
        indices = np.arange(frames) * ratio
        frame = indices.astype(int)
        fractional = (indices - frame)[:, None]
        voice = wave[frame] * (1 - fractional) + wave[frame + 1] * fractional
        seconds = np.arange(frames) / RATE
        attack = np.minimum(seconds / .006, 1)
        decay = np.exp(-np.maximum(0, seconds - held) / release)
        gain = (.13 + strength) * (.72 if layer == 9 else 1)
        recording[start:start + frames] += voice * (attack * decay * gain)[:, None]

    # Early reflections give the piano space. A quieter, irregular tail
    # falls away over one second without blurring the attacks.
    direct = recording.copy()
    for delay, gain in ((.021, .090), (.038, .064), (.067, .055), (.101, .034),
                        (.147, .023), (.183, .016), (.238, .014), (.294, .011)):
        frames = round(delay * RATE)
        recording[frames:] += direct[:-frames, ::-1] * gain
    for tap in range(13):
        delay = .31 + tap * .057 + rng.uniform(-.021, .021)
        frames = round(delay * RATE)
        gain = .011 * np.exp(-3.2 * (delay - .3))
        if tap % 3 == 1:
            gain *= -.68
        recording[frames:] += direct[:-frames, ::-1] * np.array([gain, gain * (.73 if tap % 2 else 1.23)])
    del direct
    recording = np.tanh(recording * (.78 / np.max(np.abs(recording))))
    tail = round(.38 * RATE)
    recording[-tail:] *= np.linspace(1, 0, tail)[:, None]
    return recording


def encode(name, recording, settings):
    pcm_input = ["-f", "f32le", "-ar", str(RATE), "-ac", "2"]
    with tempfile.TemporaryDirectory() as temporary:
        pcm = Path(temporary) / "piano.f32"
        recording.astype("<f4").tofile(pcm)
        source = [*pcm_input, "-i", str(pcm)]
        analysis = subprocess.run([
            "ffmpeg", "-hide_banner", "-nostats", *source,
            "-af", "ebur128=peak=true", "-f", "null", "-",
        ], capture_output=True, text=True, check=True).stderr
        loudness = float(re.findall(r"^\s*I:\s*([-\d.]+) LUFS", analysis, re.MULTILINE)[-1])
        peak = float(re.findall(r"^\s*Peak:\s*([-\d.]+) dBFS", analysis, re.MULTILINE)[-1])
        gain = min(settings.get("loudness", -22.5) - loudness, -2 - peak)
        metadata = [
            "-metadata", f"title={settings['title']}",
            "-metadata", f"composer={settings['composer']}",
            "-metadata", f"license={settings['license']}",
            "-metadata", f"comment=Rolluminati solo piano rendering. {settings['credits']} "
            f"{settings['source']} Samples: {SAMPLES} Render license: {settings['license']}",
        ]
        for extension, codec in (
            ("ogg", ["-c:a", "libopus", "-vbr", "constrained", "-b:a", "64k"]),
            ("mp3", ["-c:a", "libmp3lame", "-abr", "1", "-b:a", "96k"]),
        ):
            subprocess.run([
                "ffmpeg", "-v", "error", "-y", *source, "-af", f"volume={gain:.2f}dB",
                *codec, *metadata, str(OUT / f"{name}.{extension}"),
            ], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("track", choices=TRACKS)
    parser.add_argument("midi", type=Path)
    parser.add_argument("velocity5", type=Path)
    parser.add_argument("velocity9", type=Path)
    args = parser.parse_args()
    settings = TRACKS[args.track]
    encode(args.track, render(args.midi, {5: args.velocity5, 9: args.velocity9}, settings), settings)
