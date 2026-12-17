#!/usr/bin/env python3
"""Render David Cooke’s public-domain MIDI of Satie’s first Ogive with Salamander samples."""
import argparse
from collections import defaultdict, deque
from functools import lru_cache
from pathlib import Path
import random
import subprocess

from mido import MidiFile
import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parents[1] / "public" / "audio"


def read_notes(midi):
    for staff, track in enumerate(midi.tracks):
        tick = 0
        held = defaultdict(deque)
        for event in track:
            tick += event.time
            if event.type == "note_on" and event.velocity:
                held[event.channel, event.note].append((tick, event.velocity))
            elif event.type in ("note_off", "note_on"):
                active = held[event.channel, event.note]
                if not active:
                    raise ValueError(f"Unpaired MIDI note at tick {tick}")
                begin, velocity = active.popleft()
                yield begin, tick, staff, event.note, velocity
        if any(held.values()):
            raise ValueError("MIDI track has unreleased notes")


def score_timeline(midi, last_tick):
    tempo_map = {0: 500000}
    for track in midi.tracks:
        tick = 0
        for event in track:
            tick += event.time
            if event.type == "set_tempo":
                tempo_map[tick] = event.tempo
    changes = sorted(tempo_map)
    seconds_per_tick = np.empty(last_tick + 1)
    for begin, end in zip(changes, changes[1:] + [last_tick + 1]):
        seconds_per_tick[begin:end] = tempo_map[begin] / (1e6 * midi.ticks_per_beat)
    return np.insert(np.cumsum(seconds_per_tick[:-1]), 0, 0)


def render_distant_strings(notes, timeline, frames, sources):
    """Derive a sparse countermelody from held notes in Satie's upper voice."""
    strings = np.zeros((frames, 2), dtype=np.float32)
    roots = (57, 60, 64, 67, 69, 72, 76)

    @lru_cache(maxsize=len(roots))
    def violin(root):
        decoded = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(sources / f"violin{roots.index(root)}.wav"),
            "-t", "5", "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-",
        ])
        audio = np.frombuffer(decoded, dtype="<f4")
        contact = np.flatnonzero(abs(audio) > np.max(abs(audio)) * .055)[0]
        audio = audio[max(0, contact - round(.014 * RATE)):]
        return audio / max(1e-8, np.sqrt(np.mean(audio**2)))

    last_key = 65
    for anchor in (5, 8, 11, 15, 18, 23, 27, 31, 35, 40,
                   48, 52, 56, 61, 65, 69, 73, 78, 82):
        options = [(tick, end, key) for tick, end, staff, key, _ in notes
                   if anchor <= timeline[tick] < anchor + 2.2 and staff == 1
                   and timeline[end] - timeline[tick] > .27 and key >= 58]
        if not options:
            continue
        tick, end, written_key = max(options, key=lambda n: (
            timeline[n[1]]-timeline[n[0]] - .038*abs(last_key-(n[2]-12 if n[2] > 74 else n[2]))
        ))
        key = written_key-12 if written_key > 74 else written_key
        last_key = key
        begin = timeline[tick] + .19
        duration = min(3.0, max(1.45, timeline[end]-timeline[tick]+.70))
        time = np.arange(round(duration*RATE)) / RATE
        envelope = np.minimum(time/.64, 1) ** 1.65 * np.minimum((duration-time)/.82, 1) ** 1.35
        start = round(begin*RATE)
        nearby = sorted(roots, key=lambda root: abs(root - key))[:2]
        for root, detune, channel in zip(nearby, (-.025, .02), ((.63, .37), (.25, .48))):
            source = violin(root)
            rate = 2 ** ((key - root + detune) / 12)
            bowed = np.interp(time * RATE * rate, np.arange(len(source)), source, right=0)
            frequencies = np.fft.rfftfreq(len(time), 1 / RATE)
            colour = (1 - 1 / (1 + (frequencies / 170)**4)) / (1 + (frequencies / 2850)**6)
            bowed = np.fft.irfft(np.fft.rfft(bowed) * colour, n=len(time)) * envelope
            strings[start:start+len(time)] += bowed[:, None] * np.array(channel)
    for delay, gain in ((.043, .32), (.083, .23), (.139, .19), (.221, .14), (.328, .092)):
        frames = round(delay*RATE)
        strings[frames:] += strings[:-frames, ::-1] * gain
    return strings * (10 ** (-19 / 20) / np.max(np.abs(strings)))


def encode(name, recording, bitrate, mp3_quality, metadata):
    pcm = recording.astype("<f4").tobytes()
    for extension, codec in (
        ("ogg", ["-c:a", "libopus", "-vbr", "constrained", "-b:a", bitrate]),
        ("mp3", ["-c:a", "libmp3lame", "-q:a", mp3_quality]),
    ):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE),
                        "-ac", "2", "-i", "-", *codec, *metadata, str(OUT / f"{name}.{extension}")],
                       check=True, input=pcm)


def render(midi_path, samples, strings_sources, strings_only):
    midi = MidiFile(midi_path)
    notes = sorted(read_notes(midi))
    if not notes:
        raise ValueError("MIDI contains no notes")
    timeline = score_timeline(midi, max(end for _, end, _, _, _ in notes))
    frames = round((timeline[-1] + 2.35)*RATE)
    strings = render_distant_strings(notes, timeline, frames, strings_sources)
    encode("moonlight-strings", strings, "24k", "9", [
        "-metadata", "title=Ogive No. 1 (distant strings)",
        "-metadata", "comment=Original arrangement of Erik Satie's public-domain score with "
        "CC0 VSCO 2 Community Edition solo violin recordings by Versilian Studios.",
    ])
    if strings_only:
        return
    recording = np.zeros((frames, 2), dtype=np.float32)
    randomizer = random.Random(1905)
    chords = defaultdict(set)
    for begin, _, staff, key, _ in notes:
        chords[begin, staff].add(key)

    @lru_cache(maxsize=None)
    def sample(root, layer):
        pitch = ("C", "", "", "D#", "", "", "F#", "", "", "A")[root % 12]
        file = samples[layer] / f"{pitch}{root//12-1}v{layer}.ogg"
        decoded = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(file), "-t", "8",
            "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-",
        ])
        return np.frombuffer(decoded, dtype="<f4").reshape((-1, 2))

    for tick, end_tick, staff, key, velocity in notes:
        start = timeline[tick]
        held = timeline[end_tick] - start
        keys = sorted(chords[tick, staff])
        stagger = keys.index(key) * .006 if len(keys) >= 3 else 0
        start = round((start + .064 + stagger + randomizer.uniform(-.005, .005))*RATE)
        strength = np.interp(velocity, [26, 48, 66, 94, 110], [.15, .22, .31, .55, .67])
        strength += randomizer.uniform(-.014, .014)
        if staff == 1 and key == keys[-1]:
            strength += .105
        if staff != 1 and held < .30:
            strength *= .74
        if key < 47:
            strength *= .93
        layer = 9 if strength > .47 else 5
        root = min(108, max(21, round(key / 3)*3))
        wave = sample(root, layer)
        ratio = 2 ** ((key-root)/12)
        # Resonance lingers on release like partial pedaling. Rolling the
        # longest bass tones into the next subdivision keeps the line legible.
        release = .43 if held > .35 else .27
        if key < 48:
            release += .19
        remaining = min(round((held + release*4)*RATE), int((len(wave)-2)/ratio),
                        len(recording)-start)
        indices = np.arange(remaining)*ratio
        frame = indices.astype(int)
        fractional = (indices-frame)[:, None]
        voice = wave[frame]*(1-fractional) + wave[frame+1]*fractional
        envelope = np.exp(-np.maximum(0, indices/(ratio*RATE)-held) / release)
        gain = (.13 + strength*.97) * (.73 if layer == 9 else 1)
        recording[start:start+remaining] += voice * envelope[:, None] * gain

    for delay, gain in ((.023, .06), (.041, .048), (.075, .035), (.121, .025), (.188, .016), (.244, .011)):
        frames = round(delay*RATE)
        recording[frames:] += recording[:-frames, ::-1] * gain
    peak = np.max(np.abs(recording))
    recording *= .78 / peak
    recording = np.tanh(recording)
    fade_frames = round(.44*RATE)
    recording[-fade_frames:] *= np.linspace(1, 0, fade_frames)[:, None]
    encode("moonlight", recording, "64k", "6", [
        "-metadata", "title=Ogive No. 1", "-metadata", "composer=Erik Satie",
        "-metadata", "comment=Rolluminati performance using Alexander Holm's Salamander Grand Piano "
        "V3 (CC BY 3.0, https://creativecommons.org/licenses/by/3.0/). "
        "MIDI transcription: David Cooke (public domain).",
    ])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("midi", type=Path)
    parser.add_argument("velocity5", type=Path)
    parser.add_argument("velocity9", type=Path)
    parser.add_argument("--vsco", type=Path, default=Path(".cache/chamber"))
    parser.add_argument("--strings-only", action="store_true")
    args = parser.parse_args()
    render(args.midi, {5: args.velocity5, 9: args.velocity9}, args.vsco, args.strings_only)
