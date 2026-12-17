#!/usr/bin/env python3
"""Build the two four-take-per-control foley sprites from licensed samples."""
import argparse
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
import subprocess

import numpy as np

RATE = 44100
SLOT = .64
OUT = Path(__file__).resolve().parents[1] / "public" / "audio"


@dataclass(frozen=True)
class Gesture:
    file: str
    start: float
    length: float
    at: float
    pitch: float
    level: float
    pan: float


METAL = "metalClick.ogg"
LATCH = "metalLatch.ogg"
BOOK = "bookOpen.ogg"
PAGE = "bookFlip3.ogg"
HINGE = "creak3.ogg"
BELL = "bell_ding2.wav"
G = Gesture

# The takes have different transients, timings and gestures within each control
# family. Night favors heavier mechanisms and day favors light taps and paper.
TAKES = {
    "night": {
        "brass": [
            (G(LATCH,.02,.095,0,-2,.71,-.18), G(BELL,.075,.16,.022,-7,.14,.13)),
            (G(METAL,.073,.064,0,-3,.72,.10), G(LATCH,.099,.056,.031,-4,.32,-.24)),
            (G(LATCH,.086,.073,0,-1,.59,-.09), G(HINGE,.067,.088,.019,-4,.34,.18)),
            (G(METAL,.257,.078,0,-4,.70,-.16), G(BELL,.085,.12,.026,-8,.14,.22)),
        ],
        "switch": [
            (G(LATCH,.018,.105,0,-3,.59,-.20), G(METAL,.258,.074,.105,-1,.52,.25)),
            (G(HINGE,.055,.16,0,-4,.30,-.24), G(LATCH,.067,.09,.121,-3,.63,.17)),
            (G(METAL,.074,.058,0,-3,.58,.12), G(LATCH,.085,.078,.073,-5,.56,-.11)),
            (G(LATCH,.065,.09,0,-4,.62,-.13), G(HINGE,.064,.13,.105,-2,.33,.14), G(METAL,.26,.055,.194,-2,.30,.23)),
        ],
        "notch": [
            (G(METAL,.079,.047,0,-3,.70,.04),),
            (G(LATCH,.102,.056,0,-5,.55,-.16),),
            (G(METAL,.262,.050,0,-4,.76,.10),),
            (G(LATCH,.051,.035,0,-6,.43,-.06), G(METAL,.12,.023,.02,-4,.41,.09)),
        ],
        "enter": [
            (G(BOOK,0,.112,0,-3,.52,-.23), G(LATCH,.017,.092,.060,-3,.26,.09)),
            (G(HINGE,.053,.18,.015,-4,.49,-.13), G(BOOK,.014,.078,.085,-2,.37,.14)),
            (G(PAGE,.033,.15,0,-4,.47,.12), G(BELL,.074,.22,.102,-7,.16,-.21)),
            (G(BOOK,.006,.12,.003,-4,.50,-.22), G(METAL,.257,.063,.071,-4,.56,.11)),
        ],
        "back": [
            (G(PAGE,.022,.177,0,-5,.56,.17), G(LATCH,.113,.047,.145,-5,.43,-.16)),
            (G(HINGE,.062,.17,0,-5,.43,-.10), G(BOOK,0,.083,.117,-3,.48,.21)),
            (G(PAGE,.052,.147,0,-6,.52,.18), G(METAL,.258,.063,.141,-7,.57,-.14)),
            (G(BOOK,.013,.087,0,-5,.54,.11), G(LATCH,.083,.069,.086,-4,.37,-.20)),
        ],
        "hover": [
            (G(BOOK,.017,.067,0,-3,.66,-.16),),
            (G(PAGE,.031,.087,0,-6,.63,.14),),
            (G(HINGE,.071,.071,0,-6,.55,-.10),),
            (G(BOOK,.01,.067,0,-5,.50,.08), G(METAL,.119,.021,.027,-6,.21,-.09)),
        ],
    },
    "day": {
        "brass": [
            (G(METAL,.073,.055,0,2,.77,.13), G(BELL,.076,.105,.017,2,.095,-.21)),
            (G(LATCH,.03,.067,0,2,.68,-.10), G(BOOK,.012,.052,.016,0,.37,.18)),
            (G(METAL,.261,.063,0,4,.72,.10), G(BELL,.07,.11,.022,0,.11,-.16)),
            (G(LATCH,.092,.062,0,1,.65,-.18), G(METAL,.077,.047,.025,3,.32,.16)),
        ],
        "switch": [
            (G(METAL,.078,.060,0,3,.51,-.14), G(LATCH,.098,.064,.095,2,.54,.20)),
            (G(BOOK,.003,.081,0,1,.48,-.17), G(METAL,.257,.081,.090,4,.57,.21)),
            (G(LATCH,.024,.062,0,4,.47,.15), G(METAL,.075,.067,.111,5,.54,-.22)),
            (G(METAL,.261,.056,0,2,.45,-.08), G(LATCH,.085,.058,.081,1,.53,.19), G(BELL,.073,.11,.143,4,.12,.04)),
        ],
        "notch": [
            (G(METAL,.073,.041,0,4,.68,.06),),
            (G(METAL,.261,.040,0,2,.61,-.11),),
            (G(LATCH,.103,.043,0,3,.49,.09),),
            (G(BOOK,.004,.046,0,2,.46,-.08), G(METAL,.078,.029,.012,4,.36,.15)),
        ],
        "enter": [
            (G(PAGE,.021,.156,0,2,.52,-.20), G(BELL,.066,.25,.085,1,.12,.17)),
            (G(BOOK,0,.104,0,3,.55,-.11), G(METAL,.072,.054,.064,3,.35,.15)),
            (G(PAGE,.044,.13,0,3,.51,.10), G(METAL,.253,.063,.10,2,.26,-.17)),
            (G(BOOK,.01,.11,0,1,.51,-.16), G(BELL,.071,.24,.069,4,.15,.20)),
        ],
        "back": [
            (G(PAGE,.031,.154,0,-1,.59,.15), G(METAL,.264,.063,.108,0,.38,-.16)),
            (G(BOOK,0,.124,0,-2,.65,.16), G(LATCH,.105,.045,.080,0,.25,-.14)),
            (G(PAGE,.011,.181,0,0,.51,.16), G(BELL,.09,.19,.124,-3,.13,-.11)),
            (G(BOOK,.015,.11,0,0,.64,-.11), G(METAL,.08,.063,.14,2,.35,.19)),
        ],
        "hover": [
            (G(PAGE,.052,.067,0,2,.55,.13),),
            (G(BOOK,.015,.078,0,4,.58,-.12),),
            (G(PAGE,.036,.087,0,4,.49,.09),),
            (G(BOOK,.007,.055,0,3,.55,-.08), G(METAL,.119,.028,.028,2,.21,.08)),
        ],
    },
}
TARGETS = {"brass": -16.5, "switch": -17, "notch": -18.5, "enter": -18,
           "back": -18.5, "hover": -28}


def render(folders, theme):
    @lru_cache(maxsize=None)
    def sample(name):
        cutoff = 3200 if theme == "night" else 5200
        data = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(folders / name),
            "-af", f"highpass=f=180,lowpass=f={cutoff}", "-ar", str(RATE),
            "-ac", "1", "-f", "f32le", "-",
        ])
        return np.frombuffer(data, dtype="<f4")

    batch = []
    for kind, choices in TAKES[theme].items():
        assert len(choices) == 4
        for gestures in choices:
            dry = np.zeros((round(SLOT*RATE), 2), dtype=np.float32)
            for gesture in gestures:
                source = sample(gesture.file)
                ratio = 2 ** (gesture.pitch / 12)
                frames = round(gesture.length * RATE)
                points = gesture.start * RATE + np.arange(frames)*ratio
                points = points[points < len(source)-1]
                voice = np.interp(points, np.arange(len(source)), source)
                release = min(len(voice)//2, round(.026*RATE))
                attack = min(len(voice)//3, round((.012 if kind == "hover" else .003)*RATE))
                voice[:attack] *= np.linspace(0, 1, attack)
                voice[-release:] *= np.linspace(1, 0, release)
                # Leave room for codec pre-echo before each mechanical attack.
                start = round((gesture.at+.024)*RATE)
                pan = np.sqrt([.5-.5*gesture.pan, .5+.5*gesture.pan])
                dry[start:start+len(voice)] += voice[:, None] * gesture.level * pan

            room = dry.copy()
            taps = ((.034,.16), (.071,.095), (.135,.049), (.181,.026)) if theme == "night" else (
                    (.021,.086), (.048,.052), (.085,.023), (.119,.012))
            for delay, gain in taps:
                offset = round(delay * RATE)
                room[offset:] += dry[:-offset, ::-1] * gain
            peak = np.max(np.abs(room))
            if peak < .005:
                raise ValueError(f"{theme} {kind} take was silent")
            room *= 10**(TARGETS[kind]/20) / peak
            end = round(.035*RATE)
            room[-end:] *= np.linspace(1, 0, end)[:, None]
            batch.append(room)
    return np.concatenate(batch).astype("<f4").tobytes()


def main(folder):
    for theme in ("night", "day"):
        pcm = render(folder, theme)
        for extension, codec in (
            ("ogg", ["-c:a", "libopus", "-vbr", "on", "-b:a", "40k"]),
            ("mp3", ["-c:a", "libmp3lame", "-q:a", "8"]),
        ):
            subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2",
                 "-i", "-", *codec, "-fflags", "+bitexact",
                 "-metadata", f"title=Rolluminati {theme} controls",
                 "-metadata", "comment=Edited and mixed CC0 recordings from Kenney RPG Audio and PWL Bell dings/chimes.",
                 "-metadata", "license=https://creativecommons.org/publicdomain/zero/1.0/",
                 str(OUT / f"controls-{theme}.{extension}")], input=pcm, check=True,
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path)
    main(parser.parse_args().sources)
