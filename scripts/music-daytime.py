#!/usr/bin/env python3
"""Render the nine public-domain Mutopia scores listed in docs/DAYTIME.md."""
import argparse
from collections import defaultdict, deque
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
import random
import subprocess

from mido import MidiFile, tick2second
import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parents[1] / "public" / "audio"


@dataclass(frozen=True)
class Track:
    source: int
    title: str
    composer: str
    transcription: str
    tempo_scale: float
    beats_per_bar: float


TRACKS = (
    Track(1653, "Scherzo in E minor, Op. 16 No. 2", "Felix Mendelssohn", "Andrew C. Norman", .39, 4),
    Track(335, "Peacherine Rag", "Scott Joplin", "Antonio Palamà", .95, 2),
    Track(2164, "Waltz No. 10, Op. 39", "Johannes Brahms", "John Mamoun", 1.28, 3),
    Track(803, "August (Harvest), Op. 37a No. 8", "Pyotr Ilyich Tchaikovsky", "Till Rettig", .55, 3),
    Track(2014, "March of the Dwarfs, Op. 54 No. 3", "Edvard Grieg", "Anonymous", .90, 2),
    Track(592, "Folk Song, Op. 53 No. 5", "Felix Mendelssohn", "Stelios Samelis", 1.01, 4),
    Track(496, "Eugenia", "Scott Joplin", "Jefferson dos Santos Felix", .78, 2),
    Track(758, "Hungarian Melody, D. 817", "Franz Schubert", "Felix Braun", .91, 2),
    Track(1541, "Something Doing", "Scott Joplin and Scott Hayden", "Benjamin Bloomfield", .72, 2),
)


def read_score(midi):
    notes = []
    tempo_changes = {0: 500000}
    for staff, track in enumerate(midi.tracks):
        tick = 0
        held = defaultdict(deque)
        for event in track:
            tick += event.time
            if event.type == "set_tempo":
                tempo_changes[tick] = event.tempo
            elif event.type == "note_on" and event.velocity:
                held[event.channel, event.note].append((tick, event.velocity))
            elif event.type in ("note_off", "note_on"):
                active = held[event.channel, event.note]
                if not active:
                    raise ValueError(f"Unpaired note at tick {tick} on staff {staff}")
                start, velocity = active.popleft()
                if tick > start:
                    notes.append((start, tick, staff, event.note, velocity))
        if any(held.values()):
            raise ValueError(f"Unreleased notes on staff {staff}")
    if not notes:
        raise ValueError("MIDI contains no notes")
    return sorted(notes), sorted(tempo_changes.items())


def make_timeline(end, beats, tempos, track):
    ticks = np.arange(end)
    seconds = np.empty(end)
    for (tick, tempo), (stop, _) in zip(tempos, [*tempos[1:], (end, 0)]):
        seconds[tick:stop] = tick2second(1, beats, tempo)
    bars = ticks / (beats * track.beats_per_bar)
    pulse = 1 + .014 * np.cos(bars * 2 * np.pi) + .018 * np.sin(bars * np.pi / 4)
    pulse += .20 * np.maximum(0, 1 - (bars[-1] - bars) / 2) ** 2
    return np.insert(np.cumsum(seconds * pulse * track.tempo_scale), 0, 0)


def render(track, midi, sample):
    notes, tempos = read_score(midi)
    timeline = make_timeline(max(note[1] for note in notes), midi.ticks_per_beat, tempos, track)
    recording = np.zeros((round((timeline[-1] + 2.45) * RATE), 2), dtype=np.float32)
    pianist = random.Random(track.source)
    chords = defaultdict(set)
    for start, _, _, key, _ in notes:
        chords[start].add(key)
    chords = {tick: sorted(keys) for tick, keys in chords.items()}

    for tick, end, _, key, velocity in notes:
        start = timeline[tick]
        held = timeline[end] - start
        keys = chords[tick]
        # Roll larger chords from the bass, and leave the treble melody above
        # the accompaniment without reproducing loud default MIDI velocities.
        top = key == keys[-1]
        spread = keys.index(key) * .0045 if len(keys) >= 3 else 0
        start = round((start + .055 + spread + pianist.uniform(-.003, .003)) * RATE)
        bar = tick / (midi.ticks_per_beat * track.beats_per_bar)
        phrase = .044 * np.sin(bar * np.pi / 4) + .020 * np.cos(bar * 2 * np.pi)
        touch = .19 + .21 * (velocity / 127) + phrase + (.09 if top else 0)
        touch += pianist.uniform(-.019, .019)
        layer = 9 if touch > .53 else 5
        root = min(108, max(21, round(key / 3) * 3))
        wave = sample(root, layer)
        ratio = 2 ** ((key - root) / 12)
        release = .17 + min(held, .6) * .20 + max(0, 55 - key) * .0035
        frames = min(round((held + release * 4) * RATE), int((len(wave) - 2) / ratio),
                     len(recording) - start)
        indices = np.arange(frames) * ratio
        lower = indices.astype(int)
        fractional = (indices - lower)[:, None]
        voice = wave[lower] * (1 - fractional) + wave[lower + 1] * fractional
        envelope = np.exp(-np.maximum(0, indices / (ratio * RATE) - held) / release)
        gain = (.13 + touch * .89) * (.66 if layer == 9 else 1)
        recording[start:start + frames] += voice * envelope[:, None] * gain

    # Stereo early reflections and a quieter diffuse hall tail.
    for delay, gain in ((.021, .055), (.038, .046), (.062, .037), (.091, .028),
                        (.137, .022), (.189, .017), (.251, .014), (.334, .010),
                        (.462, .007), (.603, .004), (.755, .003)):
        frames = round(delay * RATE)
        recording[frames:] += recording[:-frames, ::-1] * gain
    peak = np.max(np.abs(recording))
    rms = np.sqrt(np.mean(np.square(recording)))
    recording *= min(.72 / peak, .067 / rms)
    fade_frames = round(.42 * RATE)
    recording[-fade_frames:] *= np.linspace(1, 0, fade_frames)[:, None]
    return recording


def encode(number, track, recording):
    name = "elation" if number == 1 else f"elation{number}"
    metadata = [
        "-metadata", f"title={track.title}",
        "-metadata", f"composer={track.composer}",
        "-metadata", f"comment=New Rolluminati performance. Mutopia {track.source}, "
        f"public-domain score, Mutopia credit: {track.transcription}. Uses Alexander Holm's adapted "
        "Salamander Grand Piano V3 samples (CC BY 3.0, https://creativecommons.org/licenses/by/3.0/).",
    ]
    pcm = recording.astype("<f4", copy=False).tobytes()
    for extension, codec in (
        ("ogg", ["-c:a", "libopus", "-vbr", "constrained", "-b:a", "72k"]),
        ("mp3", ["-c:a", "libmp3lame", "-b:a", "112k"]),
    ):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE),
                        "-ac", "2", "-i", "-", *codec, *metadata, str(OUT / f"{name}.{extension}")],
                       check=True, input=pcm)
    print(f"{name}: {track.title} ({len(recording) / RATE:.1f} s)", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("midi_dir", type=Path, help="directory with MIDI files named by Mutopia score ID")
    parser.add_argument("velocity5", type=Path)
    parser.add_argument("velocity9", type=Path)
    parser.add_argument("--track", type=int, choices=range(1, 10), help="render one track")
    args = parser.parse_args()
    samples = {5: args.velocity5, 9: args.velocity9}

    @lru_cache(maxsize=64)
    def sample(root, layer):
        pitch = {0: "C", 3: "D#", 6: "F#", 9: "A"}[root % 12]
        file = samples[layer] / f"{pitch}{root // 12 - 1}v{layer}.ogg"
        decoded = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(file), "-t", "5", "-ac", "2",
            "-ar", str(RATE), "-f", "f32le", "-",
        ])
        return np.frombuffer(decoded, dtype="<f4").reshape((-1, 2))

    for number, track in enumerate(TRACKS, start=1):
        if args.track is None or args.track == number:
            midi = MidiFile(args.midi_dir / f"{track.source}.mid")
            encode(number, track, render(track, midi, sample))


if __name__ == "__main__":
    main()
