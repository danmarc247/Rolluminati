#!/usr/bin/env python3
"""Render six quiet stereo accents for the Rolluminati ambience bus."""

import argparse
from pathlib import Path
import subprocess
import tempfile
import wave

import numpy as np

RATE = 24_000
OUT = Path(__file__).resolve().parents[1] / "public" / "audio"


def time(length):
    return np.arange(round(length * RATE)) / RATE


def db(decibels):
    return 10 ** (decibels / 20)


def smooth(t, start, end):
    section = np.clip((t - start) / (end - start), 0, 1)
    return section * section * (3 - 2 * section)


def envelope(t, rise, release):
    return smooth(t, 0, rise) * (1 - smooth(t, t[-1] - release, t[-1]))


def pulse(t, onset, rise, decay):
    age = np.maximum(0, t - onset)
    return smooth(age, 0, rise) * np.exp(-age / decay)


def band(signal, low, high):
    bins = np.fft.rfftfreq(len(signal), 1 / RATE)
    upper = 1 / (1 + (bins / high) ** 8)
    lower = bins ** 6 / (bins ** 6 + low ** 6)
    return np.fft.irfft(np.fft.rfft(signal, axis=0) * (upper * lower)[:, None], n=len(signal), axis=0)


def color_noise(rng, t, low, high):
    noise = band(rng.normal(size=(len(t), 2)), low, high)
    return noise / np.sqrt(np.mean(noise ** 2))


def audio_excerpt(folder, name, start, length):
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-ss", str(start), "-i", str(folder / name), "-t", str(length),
        "-f", "f32le", "-ac", "2", "-ar", str(RATE), "pipe:1",
    ])
    signal = np.frombuffer(raw, dtype="<f4").astype(float).reshape(-1, 2)
    if len(signal) < round(length * RATE) // 2:
        raise ValueError(f"{name} has no usable recording at {start}s")
    return signal


def headroom(signal):
    return signal / max(0.00001, np.max(np.abs(signal)))


def place(room, voice, offset, level=1):
    start = round(offset * RATE)
    count = min(len(voice), len(room) - start)
    if count > 0:
        room[start:start + count] += voice[:count] * level


def stereo(voice, position):
    pan = np.asarray(position)
    weights = np.stack((1 - pan * .36, 1 + pan * .36), axis=-1)
    return voice[:, None] * weights


def reflections(direct, taps, low, high):
    dark = band(direct, low, high)
    result = direct.copy()
    for delay, gain, reverse in taps:
        place(result, dark[:, ::-1] if reverse else dark, delay, gain)
    return result


def night_bell(folder):
    t = time(7.6)
    rng = np.random.default_rng(413)
    room = color_noise(rng, t, 155, 640) * (.035 * pulse(t, .12, 1.5, 2.8))[:, None]
    nave = audio_excerpt(folder, "church-room.mp3", 5.2, 6)
    place(room, headroom(band(nave, 155, 860)), .28, .085)
    toll = audio_excerpt(folder, "old-church-bell.mp3", .53, 3.9)
    toll_time = time(len(toll) / RATE)
    toll = headroom(band(toll, 190, 1040)) * envelope(toll_time, .26, 1.2)[:, None]
    place(room, toll, .64, .50)
    # A quiet, slightly inharmonic resonance outlasts the recorded bell.
    tail = sum(np.sin(2 * np.pi * hz * t) * weight * pulse(t, .85, .3, decay)
               for hz, weight, decay in [(193, .037, 1.7), (288, .028, 1.5), (468, .017, 1.1)])
    room += stereo(tail, -.38)
    return reflections(room, [(0.117, .20, True), (.253, .13, False), (.419, .075, True)], 180, 950)


def night_leaves():
    t = time(5.5)
    rng = np.random.default_rng(842)
    gust = color_noise(rng, t, 190, 910)
    leaf = color_noise(rng, t, 590, 2690)
    env = sum(weight * pulse(t, onset, rise, delay) for onset, rise, delay, weight in [
        (.21, .58, .69, .18), (1.13, .39, .66, .35), (2.31, .75, .73, .49), (3.45, .35, .59, .25),
    ])
    lateral = np.sin(2 * np.pi * .18 * t) * .17
    room = gust * np.sqrt(env)[:, None] * .18
    room += leaf * stereo(env * (.68 + .32 * np.sin(2 * np.pi * (1.1 * t + .19 * np.sin(t)))), lateral)
    room = band(room, 170, 2780)
    return reflections(room, [(.075, .09, True), (.131, .06, False)], 240, 1510)


def night_gallery(folder):
    t = time(4.5)
    rng = np.random.default_rng(158)
    room = color_noise(rng, t, 140, 660) * (.028 * pulse(t, .05, 1, 1.5))[:, None]
    dry_creak = audio_excerpt(folder, "creak3.ogg", 0, .34)
    sample_positions = np.arange(0, len(dry_creak) - 1, .48)
    creak = np.column_stack([
        np.interp(sample_positions, np.arange(len(dry_creak)), channel) for channel in dry_creak.T
    ])
    creak_t = time(len(creak) / RATE)
    creak = headroom(band(creak, 145, 1450)) * envelope(creak_t, .09, .18)[:, None]
    place(room, creak, .32, .36)
    # Separate low, sliding timber modes from the short surface break.
    for onset, strength in [(.37, .16), (.99, .28), (1.79, .09)]:
        age = np.maximum(0, t - onset)
        floor = (np.sin(2 * np.pi * (146 * age - 19 * age ** 2))
                 + .51 * np.sin(2 * np.pi * (227 * age - 27 * age ** 2)))
        room += stereo(strength * floor * pulse(t, onset, .1, .31), .44)
    return reflections(room, [(.093, .18, True), (.174, .12, False), (.314, .07, True)], 135, 1040)


def day_brook(folder):
    t = time(6.6)
    rng = np.random.default_rng(421)
    room = np.zeros((len(t), 2))
    stream = headroom(band(audio_excerpt(folder, "fountain.mp3", 2.3, 5.8), 320, 3190))
    # Distant water is a soft wash, without the near microphone's spurts.
    stream = .19 * np.tanh(stream / .19)
    stream_t = time(len(stream) / RATE)
    gains = .17 + .085 * np.sin(2 * np.pi * .29 * stream_t - 1.4) + .043 * np.sin(2 * np.pi * .93 * stream_t)
    place(room, stream * (envelope(stream_t, .8, 1.35) * gains)[:, None], .28)
    # Tiny falling bubbles are short downward chirps with a diffuse onset.
    for onset in [.92, 1.14, 1.61, 2.68, 3.04, 3.12, 4.29, 4.56, 5.36]:
        age = np.maximum(0, t - onset)
        frequency = rng.uniform(830, 1760)
        bubble = np.sin(2 * np.pi * (frequency * age - rng.uniform(425, 800) * age ** 2))
        room += stereo(bubble * pulse(t, onset, .013, .065) * rng.uniform(.004, .011), rng.uniform(-.72, .72))
    return reflections(room, [(.058, .085, True), (.107, .042, False)], 340, 2440)


def day_canopy():
    t = time(5.4)
    rng = np.random.default_rng(233)
    lower = color_noise(rng, t, 360, 1650)
    upper = color_noise(rng, t, 1140, 3950)
    room = np.zeros((len(t), 2))
    for onset, position, strength in [(.25, -.53, .24), (1.83, .20, .37), (3.59, .54, .23)]:
        env = pulse(t, onset, .37, .66)
        flutter = .60 + .40 * np.sin(2 * np.pi * (3.3 * t + .27 * np.sin(3 * t) + onset))
        room += (lower * stereo(env * strength * .43, position)
                 + upper * stereo(env * flutter * strength * .52, position))
    return reflections(room, [(.036, .09, True), (.087, .055, False)], 380, 2600)


def day_glass():
    t = time(6.2)
    rng = np.random.default_rng(719)
    room = color_noise(rng, t, 330, 1340) * (.028 * pulse(t, .2, 1.3, 2.3))[:, None]
    # Three non-metered contacts. Inharmonic glass with no played melody.
    for onset, pitch, pan, level in [(1.13, 1189, -.42, .075), (1.69, 1487, .08, .045), (3.56, 1327, .48, .069)]:
        age = np.maximum(0, t - onset)
        voice = sum(np.sin(2 * np.pi * pitch * ratio * age + index) * amp * pulse(t, onset, .036, decay)
                    for index, (ratio, amp, decay) in enumerate([(1, 1, .68), (1.51, .28, .34), (2.43, .13, .19)]))
        room += stereo(voice * level, pan)
    return reflections(room, [(.062, .16, True), (.138, .084, False), (.217, .045, True)], 490, 2190)


def encode(name, title, signal, peak, credits):
    t = time(len(signal) / RATE)
    shaped = band(signal, 115, 4300) * envelope(t, .23, .79)[:, None]
    pcm = np.round(headroom(shaped) * db(peak) * 32767).astype("<i2")
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp) / "room.wav"
        with wave.open(str(path), "wb") as file:
            file.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
            file.writeframes(pcm.tobytes())
        for extension, options in [
            ("ogg", ["-c:a", "libopus", "-vbr", "on", "-b:a", "56k"]),
            ("mp3", ["-c:a", "libmp3lame", "-b:a", "64k"]),
        ]:
            subprocess.run([
                "ffmpeg", "-v", "error", "-y", "-i", str(path), *options,
                "-metadata", f"title={title}", "-metadata", f"comment={credits}",
                str(OUT / f"ambience-{name}.{extension}"),
            ], check=True)


def main(folder):
    cues = [
        ("night-4", "A bell beyond the cloister", night_bell(folder), -35,
         "Original synthesis and mix; CC0 recordings by dsp9000 and senorstudy (Freesound)."),
        ("night-5", "Leaves in the passage", night_leaves(), -35,
         "Original filtered noise and room synthesis for Rolluminati."),
        ("night-6", "The gallery settles", night_gallery(folder), -35,
         "Original synthesis and mix; CC0 creak recording by Kenney Vleugels (RPG Audio)."),
        ("day-4", "Brook behind the wall", day_brook(folder), -34,
         "Original bubble synthesis and mix; CC0 fountain recording by Nox_Sound (Freesound)."),
        ("day-5", "Lime leaves in sunlight", day_canopy(), -34,
         "Original filtered noise and room synthesis for Rolluminati."),
        ("day-6", "Glass in the garden", day_glass(), -35,
         "Original inharmonic glass and room synthesis for Rolluminati."),
    ]
    for cue in cues:
        encode(*cue)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, help="Cached CC0 sources described in docs/AMBIENCE.md")
    main(parser.parse_args().sources)
