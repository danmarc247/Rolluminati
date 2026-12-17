#!/usr/bin/env python3
"""Render 35 day and 35 night dice throws from Kenney's CC0 Casino Audio."""
import argparse
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
import random
import subprocess

import numpy as np

RATE = 44100
SLOT = .92
TAKES_PER_BANK = 7
OUT = Path(__file__).resolve().parents[1] / "public" / "audio"


@dataclass(frozen=True)
class Gesture:
    file: str
    duration: float
    settle_at: float
    settle_level: float
    hand: bool = False


# Seven ways dice land. Each of the five banks uses a different primary and
# settling recording; the grip and landing rhythm also vary across the banks.
GESTURES = (
    Gesture("dice-throw-1.ogg", .56, .313, .19, True),
    Gesture("dice-throw-2.ogg", .43, .242, .24),
    Gesture("dice-throw-3.ogg", .57, .378, .29, True),
    Gesture("die-throw-1.ogg", .52, .162, .30),
    Gesture("die-throw-2.ogg", .48, .094, .39, True),
    Gesture("die-throw-3.ogg", .55, .213, .25),
    Gesture("die-throw-4.ogg", .51, .348, .28),
)
SETTLES = ("die-throw-1.ogg", "die-throw-2.ogg", "die-throw-3.ogg", "die-throw-4.ogg")
HANDS = ("dice-grab-1.ogg", "dice-grab-2.ogg", "dice-shake-1.ogg", "dice-shake-2.ogg", "dice-shake-3.ogg")


def sound_bank(source_dir, day, bank):
    filters = ("highpass=f=145,lowpass=f=6500,equalizer=f=980:t=q:w=.9:g=1.5" if day else
               "highpass=f=110,lowpass=f=4050,equalizer=f=330:t=q:w=.85:g=2.2")
    dice = random.Random(190500 + int(day)*501 + bank*83)

    @lru_cache(maxsize=None)
    def sample(filename):
        raw = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(source_dir / filename),
            "-af", filters, "-ar", str(RATE), "-ac", "1", "-f", "f32le", "-",
        ])
        wave = np.frombuffer(raw, dtype="<f4")
        # Remove leading air while preserving the original attack contour.
        active = np.flatnonzero(np.abs(wave) > np.max(np.abs(wave))*.022)
        return wave[max(0, active[0]-190):] if len(active) else wave

    def lay(room, filename, at, length, pitch, volume, pan):
        wave = sample(filename)
        points = np.arange(round(length*RATE))*2**(pitch/12)
        points = points[points < len(wave)-1]
        if len(points) < 10:
            return
        signal = np.interp(points, np.arange(len(wave)), wave)
        head = min(round(.004*RATE), len(signal)//3)
        tail = min(round(.049*RATE), len(signal)//3)
        signal[:head] *= np.linspace(0, 1, head)
        signal[-tail:] *= np.linspace(1, 0, tail)
        start = round(at*RATE)
        length = min(len(signal), len(room)-start)
        pan_gains = np.sqrt([.5-.5*pan, .5+.5*pan])
        room[start:start+length] += signal[:length, None]*volume*pan_gains

    result = []
    for index in range(TAKES_PER_BANK):
        gesture = GESTURES[(index+bank*2+int(day)*3) % len(GESTURES)]
        primary = gesture.file
        settle = SETTLES[(index*3+bank+int(day)) % len(SETTLES)]
        if settle == primary:
            settle = SETTLES[(SETTLES.index(settle)+1) % len(SETTLES)]
        board = np.zeros((round(SLOT*RATE), 2), dtype=np.float32)
        pan = dice.uniform(-.31, .31)
        at = .028 + (.04 if gesture.hand else 0) + dice.uniform(0, .027)
        if gesture.hand:
            lay(board, HANDS[(bank+index+int(day)) % len(HANDS)], .024,
                .083+dice.uniform(.015,.05), dice.uniform(-.8,.7),
                .09+dice.uniform(.014,.047), -.40*pan)

        pitch = dice.uniform(-.6,.65) + (.46 if day else -.36)
        lay(board, primary, at, gesture.duration + dice.uniform(-.066,.062),
            pitch, .72 + dice.uniform(-.12,.08), pan)
        settle_at = at + gesture.settle_at + dice.uniform(-.032,.036)
        lay(board, settle, settle_at, .105 + dice.uniform(.019,.087),
            -pitch*.51 + dice.uniform(-.81,.38),
            gesture.settle_level*dice.uniform(.73,1.08), -.7*pan+.09)

        # A few long throws include one separate very quiet tail impact.
        if (index+bank) % 4 == 0:
            lay(board, SETTLES[(index+bank+2) % len(SETTLES)], settle_at+.13,
                .101, pitch - .44, .092, dice.uniform(-.23,.23))

        mixed = board.copy()
        taps = ((.018,.107),(.041,.062),(.073,.035),(.109,.015)) if day else (
               (.026,.125),(.063,.076),(.106,.044),(.161,.021))
        for delay, gain in taps:
            frames = round(delay*RATE)
            mixed[frames:] += board[:-frames, ::-1]*gain
        release = round(.067*RATE)
        mixed[-release:] *= np.linspace(1, 0, release)[:, None]
        peak = np.max(np.abs(mixed))
        if peak < .02:
            raise ValueError(f"Missing attack in bank {bank}, take {index}, {primary}")
        peak_dB = dice.uniform(-16.3,-13.6) - (0 if day else .55)
        mixed *= 10**(peak_dB/20)/peak
        result.append(mixed)
    return np.concatenate(result).astype("<f4").tobytes()


def main(folder):
    for day in (False, True):
        theme = "day" if day else "night"
        for bank in range(5):
            pcm = sound_bank(folder, day, bank)
            name = f"dice-{theme}-{bank+1}"
            for extension, codec in (
                ("ogg", ["-c:a", "libopus", "-vbr", "on", "-b:a", "52k"]),
                ("mp3", ["-c:a", "libmp3lame", "-q:a", "7"]),
            ):
                subprocess.run(
                    ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2",
                     "-i", "-", *codec, "-fflags", "+bitexact", "-metadata", f"title=Rolluminati {name}",
                     "-metadata", "comment=Kenney Casino Audio CC0 recordings; edited, filtered, mixed and reverberated.",
                     "-metadata", "license=https://creativecommons.org/publicdomain/zero/1.0/",
                     str(OUT / f"{name}.{extension}")], input=pcm, check=True,
                )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("casino_audio", type=Path)
    main(parser.parse_args().casino_audio)
