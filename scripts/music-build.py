#!/usr/bin/env python3
"""Render the Rolluminati game cues, optionally with the sampled waltz."""
import argparse
import pathlib
import random
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "audio"
OUT.mkdir(parents=True, exist_ok=True)

CUES = {
    "click": (0.16, [(4, .001, .034, 88, .22, 0), (5, .006, .035, 98, .105, .08)]),
    "throw": (0.67, [(4, t, .04, n, v, p) for t, n, v, p in
                    [(.001, 64,.28,-.45), (.048, 72,.20,.26), (.098, 65,.31,.51),
                     (.146, 77,.16,-.31), (.192, 68,.22,.35), (.26, 63,.26,-.12),
                     (.351, 74,.14,.24), (.446, 67,.17,-.18), (.506, 72,.11,.08)]]),
    "counter": (0.23, [(4, .002, .05, 83, .20, -.14), (4, .045, .046, 70, .29, .16)]),
    "hit": (0.34, [(4, 0, .05, 52, .43, .06), (3, .003, .13, 36, .34, -.08)]),
    "gem": (0.61, [(5, .01, .17, 81, .22, -.26), (5, .064, .22, 88, .21, .29),
                   (5, .111, .24, 93, .17, .01)]),
    "heal": (0.69, [(2, .006, .23, 72, .12, -.3), (2, .078, .26, 76, .13, .2),
                    (5, .16, .29, 81, .20, 0)]),
    "victory": (1.53, [(0, .01+i*.10, .45, n, .24, (-1)**i*.26)
                        for i, n in enumerate((60, 64, 67, 72, 76, 79))] +
                [(1, .32, .78, 72, .17, .39), (5, .51, .51, 84, .19, -.19), (3, .32, .72, 48, .24, -.35)]),
    "defeat": (1.34, [(0, .01+i*.19, .52, n, .22, (-1)**i*.18)
                        for i, n in enumerate((69, 65, 64, 57))] +
                [(2, .39, .68, 52, .15, -.31), (3, .58, .36, 45, .19, -.3)]),
    "wager": (0.43, [(4, .008, .044, 79, .29, -.23), (5, .022, .14, 86, .18, -.19),
                      (4, .089, .05, 73, .20, .25), (5, .113, .16, 94, .13, .22)]),
    "tick": (0.13, [(4, .001, .029, 91, .16, .04)]),
    "start": (0.84, [(0, .006, .3, 57, .22, -.3), (0, .107, .37, 64, .22, .04),
                     (5, .19, .34, 81, .18, .24)]),
    "eclipse": (3.60, [(6, .004, 2.92, 37, .13, -.09), (6, .06, 2.99, 56, .12, -.46),
                       (6, .17, 2.66, 65, .105, .31), (6, .31, 2.40, 77, .077, -.36),
                       (6, .51, 2.19, 85, .058, .5), (6, .79, 1.94, 87, .036, .17),
                       (6, 1.20, 1.56, 80, .049, -.20)]),
    "daybreak": (3.05, [(6, .04, 2.60, 49, .086, -.13), (6, .23, 2.42, 56, .075, -.40),
                        (6, .55, 2.18, 65, .063, .36), (6, .71, 2.01, 77, .063, -.25),
                        (6, .95, 1.84, 85, .043, .43)]),
}

FOLEY = {
    "throw": ("dice-throw-1.ogg", 0.30),
    "throw-soft": ("dice-throw-3.ogg", 0.27),
    "counter": ("die-throw-4.ogg", 0.19),
    "wager": ("chip-lay-2.ogg", 0.22),
    "day-throw": ("dice-throw-2.ogg", 0.26),
    "day-throw-soft": ("die-throw-2.ogg", 0.23),
    "day-counter": ("dice-grab-1.ogg", 0.18),
    "day-wager": ("chips-stack-2.ogg", 0.20),
}

DAY_CUES = {
    "click": (.16, [(4, .005, .04, 71, .22, -.11), (0, .009, .055, 76, .13, .14)]),
    "throw": (.62, [(4, time, .048, key, level, pan) for time, key, level, pan in
                    [(0, 52, .23, -.42), (.033, 63, .28, .34), (.119, 56, .22, -.21),
                     (.225, 59, .25, .07), (.382, 54, .23, .36), (.516, 57, .15, -.14)]]),
    "throw-soft": (.59, [(4, time, .043, key, level, pan) for time, key, level, pan in
                         [(.006, 64, .24, .26), (.072, 54, .29, -.25), (.175, 60, .24, .06),
                          (.301, 55, .23, .34), (.433, 58, .20, -.10)]]),
    "counter": (.29, [(4, .007, .057, 64, .27, -.12), (0, .024, .077, 60, .18, .16)]),
    "hit": (.28, [(4, .008, .053, 53, .28, -.17), (4, .033, .061, 48, .24, .11),
                   (3, .035, .105, 43, .22, -.07)]),
    "gem": (.54, [(0, .010, .19, 76, .28, -.13), (0, .074, .22, 79, .29, .22),
                   (5, .127, .22, 84, .075, .07)]),
    "heal": (.68, [(0, .01, .27, 67, .22, -.12), (0, .102, .26, 71, .20, .04),
                    (0, .185, .37, 74, .24, .23), (2, .20, .28, 79, .048, .36)]),
    "victory": (1.43, [(0, t, .45, k, v, p) for t, k, v, p in
                       [(.01, 67, .22, -.14), (.10, 71, .24, .05), (.21, 74, .23, .12),
                        (.34, 79, .23, .23), (.54, 74, .15, .12), (.55, 83, .20, .37),
                        (.56, 67, .13, -.15)]]),
    "defeat": (1.06, [(0, .012, .36, 76, .19, .23), (0, .135, .41, 72, .24, .08),
                       (0, .31, .49, 69, .19, -.04), (3, .35, .39, 48, .15, -.33)]),
    "wager": (.41, [(4, .006, .047, 66, .22, -.25), (4, .054, .05, 78, .21, .22),
                     (0, .104, .11, 64, .13, -.09)]),
    "tick": (.11, [(4, .004, .031, 76, .18, -.07), (0, .01, .025, 79, .062, .08)]),
    "start": (.87, [(0, .009, .26, 55, .22, -.25), (0, .085, .27, 62, .21, .03),
                     (0, .179, .34, 71, .20, .22), (2, .234, .30, 74, .062, .35)]),
}

PIANO_LICKS = {
    "eclipse": (
        ("C5", 1, .41, 1.05, .32), ("A5", -1, .74, .96, .31),
        ("F#5", -1, 1.07, .97, .25), ("D#5", 0, 1.54, .87, .21),
    ),
    "daybreak": (
        ("F#4", -1, .06, .82, .33), ("A4", -1, .19, .88, .29),
        ("C5", 1, .36, 1.02, .38), ("D#5", 0, .54, 1.15, .31),
        ("F#5", -1, .72, 1.30, .30), ("A5", -1, .92, 1.40, .23),
    ),
    "heal": (("C5", 0, .07, .25, .085), ("A5", 0, .23, .36, .12)),
    "start": (("A3", 0, .04, .31, .12), ("D#4", 1, .21, .46, .14)),
    "victory": (("C5", 0, .25, .46, .18), ("F#5", 1, .53, .59, .15)),
    "defeat": (("F#4", -1, .18, .45, .17), ("D#4", 1, .51, .51, .14)),
}


IMPACT_TAKES = {
    "click": ((0, .026), (0, .014, .039), (.004,)),
    "throw": ((0, .03, .104, .202, .281, .424),
              (0, .06, .081, .162, .315, .457),
              (.006, .081, .19, .23, .332, .481)),
    "counter": ((0, .059), (.022, .061, .113), (.006, .034)),
    "hit": ((0, .029), (.006, .042, .072), (.003, .099)),
    "wager": ((.009, .060, .121), (.004, .092), (.010, .043, .075, .138)),
    "tick": ((.008,), (.003, .030), (.006, .018)),
}

MUSIC_TAKES = {
    # Each phrase uses its own contour and phrasing. Positive degrees select
    # an upper register and negative degrees select the octave below.
    "gem": (((.02, 2), (.09, 4), (.21, 7)),
            ((.01, 4), (.12, 7), (.17, 6), (.28, 8)),
            ((.01, 7), (.065, 4), (.13, 9))),
    "heal": (((.015, 0), (.17, 2), (.29, 4)),
             ((.025, -2), (.17, 0), (.21, 4), (.35, 7)),
             ((.015, 4), (.13, 2), (.27, 0), (.30, 7))),
    "victory": (((.017, 0), (.12, 2), (.23, 4), (.36, 7), (.57, 9)),
                ((.009, 4), (.11, 7), (.20, 6), (.31, 8), (.49, 11)),
                ((.016, 7), (.10, 4), (.21, 5), (.31, 6), (.46, 9), (.54, 7))),
    "defeat": (((.01, 5), (.20, 3), (.42, 0)),
               ((.02, 4), (.16, 5), (.29, 2), (.43, -1), (.59, 0)),
               ((.02, 7), (.18, 5), (.38, 4), (.57, 2))),
    "start": (((.014, -2), (.11, 2), (.24, 6)),
              ((.017, -4), (.09, 0), (.19, 3), (.32, 7)),
              ((.022, 0), (.15, 2), (.21, 4), (.35, 2), (.43, 7))),
}

ROLL_RECORDINGS = {
    True: ("die-throw-1.ogg", "dice-shake-2.ogg", "dice-throw-1.ogg",
           "die-throw-4.ogg", "dice-grab-2.ogg", "dice-throw-3.ogg",
           "dice-shake-3.ogg", "die-throw-3.ogg"),
    False: ("die-throw-3.ogg", "dice-shake-1.ogg", "dice-throw-2.ogg",
            "dice-throw-3.ogg", "dice-grab-1.ogg", "die-throw-1.ogg",
            "dice-shake-2.ogg", "die-throw-2.ogg"),
}
PIANO_ROOTS = {0: "C", 3: "D#", 6: "F#", 9: "A"}

SPRITE_SLOTS = {
    "click": .29, "throw": .73, "counter": .37, "hit": .37, "gem": .75, "heal": .88,
    "victory": 1.26, "defeat": 1.32, "wager": .33, "tick": .20, "start": .87,
}
SPRITE_IMPACTS = {
    "click": ((0, .018), (.006, .043), (0, .010, .025), (.008, .031, .060), (.003, .064)),
    "throw": ((0, .047, .121, .263, .375, .496, .57),
              (0, .026, .085, .109, .238, .409),
              (.011, .064, .14, .273, .312, .514),
              (.013, .106, .153, .19, .323, .392, .538),
              (0, .053, .059, .171, .282, .42, .564)),
    "counter": ((0, .019, .064), (.004, .089, .149), (.019, .041), (.002, .037, .120), (.012, .073)),
    "hit": ((0, .052, .111), (.014, .116), (.004, .02), (0, .046, .075), (.021, .049, .103)),
    "wager": ((.007, .063, .154), (.012, .036, .081), (.002, .108), (.009, .046, .100), (.002, .022, .058, .143)),
    "tick": ((.002, .013, .044), (.005, .045), (.013, .032), (.006, .057), (.012,)),
}
SPRITE_PHRASES = {
    "gem": (((.01, 2), (.07, 6), (.19, 9)), ((.02, 4), (.14, 8), (.23, 7)),
            ((.013, 6), (.088, 7), (.16, 11)), ((.022, 5), (.102, 9)), ((.011, 7), (.14, 5), (.252, 10))),
    "heal": (((.018, 2), (.11, 3), (.29, 7)), ((.01, 4), (.16, 6), (.36, 7)),
             ((.02, 2), (.11, 0), (.23, 4), (.36, 6)), ((.024, -2), (.19, 2), (.31, 5)),
             ((.021, 0), (.16, 4), (.176, 6), (.37, 9))),
    "victory": (((.015, 0), (.102, 3), (.229, 6), (.43, 10)),
                ((.021, 4), (.134, 6), (.264, 8), (.407, 11), (.52, 9)),
                ((.011, 2), (.086, 5), (.23, 8), (.31, 7), (.47, 11)),
                ((.031, 3), (.182, 6), (.291, 9), (.44, 13)),
                ((.016, 1), (.114, 4), (.237, 7), (.381, 9), (.53, 12))),
    "defeat": (((.017, 6), (.18, 4), (.37, 2), (.51, 0)),
               ((.032, 2), (.177, 6), (.25, 4), (.44, 1)),
               ((.016, 8), (.102, 6), (.29, 3), (.49, 1), (.57, 0)),
               ((.02, 8), (.23, 5), (.34, 3), (.55, 2)),
               ((.012, 4), (.14, 2), (.245, 0), (.53, -3))),
    "start": (((.023, -3), (.11, 1), (.22, 6)), ((.01, 2), (.111, 5), (.26, 8)),
              ((.032, -1), (.14, 3), (.214, 6), (.39, 8)), ((.025, 0), (.094, 4), (.275, 9)),
              ((.024, -3), (.132, 0), (.222, 5), (.34, 7))),
}


def variation(name, index, day):
    seed = sum(map(ord, name)) + index*309 + day*3001
    randomizer = random.Random(seed)
    if name in IMPACT_TAKES:
        takes = IMPACT_TAKES[name] if index < 3 else SPRITE_IMPACTS[name]
        times = takes[(index + int(day)) % len(takes)]
        center = {"click": 78, "throw": 63, "counter": 70, "hit": 51, "wager": 77, "tick": 87}[name]
        events = []
        for beat, start in enumerate(times):
            pan = randomizer.uniform(-.39, .39)
            pitch = center + randomizer.randint(-6, 6) - 6*day
            gain = randomizer.uniform(.13, .23) if name != "tick" else .13
            events.append((4, start, .045, pitch, gain, pan))
            if name in ("click", "hit", "wager") and (beat == 0 or beat == len(times)-1):
                voice = 0 if day or name == "hit" else 5
                events.append((voice, start+.011, .075, pitch-12 if name == "hit" else pitch+5, .11, -pan))
        end = times[-1] + (.14 if name == "throw" else .125)
        if name == "throw":
            # Different source takes include individual impacts and shakes.
            return end, events, (ROLL_RECORDINGS[day][index], .22 if day else .25), ()
        return end, events, None, ()

    phrases = MUSIC_TAKES[name] if index < 3 else SPRITE_PHRASES[name]
    times = phrases[(index + int(day)) % len(phrases)]
    home = {"gem": 74, "heal": 60, "victory": 67, "defeat": 62, "start": 60}[name]
    tonic = home + ((0, 5, 2, 4, -2, 1, 0, 3) if day else (-3, 0, 2, -1, 4, -5, 1, -2))[index]
    scale = (0, 2, 4, 5, 7, 9, 11) if day else (0, 2, 3, 5, 7, 8, 11)
    events = []
    licks = []
    for beat, (start, degree) in enumerate(times):
        pitch = tonic + scale[degree % 7] + 12*(degree//7)
        pan = randomizer.uniform(-.33, .33)
        duration = (.23 + randomizer.uniform(0, .10)) * (1 if day else 1.28)
        instrument = 5 if name == "gem" and not day else 0
        volume = (.18 if instrument == 0 else .13) * randomizer.uniform(.85, 1.15)
        events.append((instrument, start, duration, pitch, volume, pan))
        if beat == 0 and name in ("defeat", "victory", "start"):
            events.append((3, start+.008, duration, pitch-19, .105, -.22))
        if (beat % 2 == index % 2 or beat == len(times)-1) and instrument == 0:
            sample = round(pitch / 3)*3
            label = f"{PIANO_ROOTS[sample % 12]}{sample//12-1}"
            licks.append((label, pitch-sample, start+.006, duration+.14, .14 if day else .18))
    tail = (.52 if day else .66) if name in ("victory", "defeat") else .39
    return times[-1][0] + tail, events, None, licks


# Source, trim start, duration, mix delay, level, high-pass, low-pass.
# The night sounds sit deeper in the room. Day accents are shorter and drier.
GOTHIC_LAYERS = {
    "eclipse": (
        ("doorOpen_1.ogg", .085, .53, .045, .081, 125, 2450),
        ("old-church-bell.mp3", 0, 2.64, .29, .21, 94, 2250),
    ),
    "daybreak": (
        ("bookFlip2.ogg", .024, .34, .06, .105, 290, 4200),
        ("bell_ding2.wav", .058, .82, .70, .072, 410, 4100),
    ),
    "start": (("creak3.ogg", .045, .20, .06, .13, 135, 2650),),
    "start-2": (("metalLatch.ogg", .017, .14, .041, .093, 180, 2800),),
    "start-3": (("doorOpen_1.ogg", .11, .38, .08, .061, 170, 3150),),
    "click-3": (("metalClick.ogg", .073, .075, .012, .12, 380, 3970),),
    "tick-3": (("metalLatch.ogg", .015, .062, .008, .076, 620, 3400),),
    "counter-4": (("metalClick.ogg", .256, .081, .054, .16, 275, 3650),),
    "victory": (("old-church-bell.mp3", .017, .89, .26, .13, 150, 2700),),
    "defeat-3": (("bookFlip3.ogg", .025, .19, .23, .105, 215, 2800),),
    "day-start": (("bookOpen.ogg", .003, .095, .022, .14, 340, 4650),),
    "day-start-3": (("bookFlip3.ogg", .026, .18, .046, .11, 330, 4600),),
    "day-gem-2": (("bell_ding2.wav", .064, .33, .10, .10, 590, 4500),),
    "day-wager-3": (("bookFlip2.ogg", .07, .16, .055, .14, 365, 4700),),
}


def render(engine, name, seconds, events, foley=None, piano=None, gothic=None, raw=False):
    data = "\n".join([f"{seconds} 0"] + [" ".join(map(str, event)) for event in events])
    pcm = subprocess.run([engine], input=data.encode(), check=True, stdout=subprocess.PIPE).stdout
    inputs = ["-f", "s16le", "-ar", "44100", "-ac", "2", "-i", "-"]
    filters = []
    if foley:
        filename, level = FOLEY[name]
        inputs += ["-i", str(foley / filename)]
        filters = ["-filter_complex",
                   f"[0:a]volume=0.56[score];[1:a]aformat=sample_rates=44100:channel_layouts=stereo,"
                   f"highpass=f=110,lowpass=f=4600,volume={level},"
                   f"afade=t=in:d=0.006,aecho=1:1:"
                   f"{'18|37:0.08|0.035' if name.startswith('day-') else '29|51:0.11|0.05'}[foley];"
                   f"[score][foley]amix=inputs=2:duration=first:normalize=0,"
                   f"afade=t=out:st={seconds-.06}:d=0.06"]
    if name == "eclipse":
        filters = ["-filter_complex",
                   "[0:a]asplit[main][reverse];"
                   "[reverse]atrim=start=0.27:end=0.80,highpass=f=500,lowpass=f=3500,"
                   "aecho=1:1:35|59:0.14|0.08,areverse,asetpts=N/SR/TB,"
                   "afade=t=in:d=0.24,afade=t=out:st=0.38:d=0.16,volume=0.30[breath];"
                   "[main]adelay=235:all=1[body];"
                   "[body][breath]amix=inputs=2:duration=first:normalize=0,"
                   "atrim=duration=3.6,afade=t=out:st=2.62:d=0.98"]
    if piano and name in PIANO_LICKS:
        taps = []
        licks = PIANO_LICKS[name]
        for index, (key, semitones, delay, length, level) in enumerate(licks, start=1):
            inputs += ["-i", str(piano / f"{key}v5.ogg")]
            sample_rate = round(44100 * 2 ** (semitones/12))
            taps.append(f"[{index}:a]aformat=sample_rates=44100:channel_layouts=stereo,"
                        f"asetrate={sample_rate},aresample=44100,highpass=f=170,lowpass=f=4600,"
                        f"atrim=duration={length},afade=t=in:d=0.012,"
                        f"afade=t=out:st={length*.44}:d={length*.56},volume={level},"
                        f"adelay={round(delay*1000)}:all=1[piano{index}]")
        notes = "".join(f"[piano{index}]" for index in range(1, len(licks)+1))
        piano_mix = (f"{notes}amix=inputs={len(licks)}:normalize=0,"
                     "aecho=1:1:37|71|111|167|239:0.19|0.13|0.10|0.065|0.04[hall]")
        tail = f"[bodymix][hall]amix=inputs=2:duration=first:normalize=0,afade=t=out:st={seconds-.09}:d=0.09"
        body = filters[1] if filters else "[0:a]volume=0.74"
        filters = ["-filter_complex", ";".join([f"{body}[bodymix]", *taps, piano_mix, tail])]
    if gothic and name in GOTHIC_LAYERS:
        day = name.startswith("day")
        tail = "24|50|91:0.11|0.062|0.034" if day else "39|82|149|236:0.19|0.11|0.064|0.030"
        channels = []
        samples = []
        for file, offset, duration, delay, level, high, low in GOTHIC_LAYERS[name]:
            index = inputs.count("-i")
            inputs += ["-i", str(gothic / file)]
            channel = f"room{index}"
            channels.append(f"[{channel}]")
            release = min(.38, duration*.42)
            samples.append(
                f"[{index}:a]aformat=sample_rates=44100:channel_layouts=stereo,"
                f"atrim=start={offset}:duration={duration},asetpts=N/SR/TB,"
                f"highpass=f={high},lowpass=f={low},volume={level},"
                f"afade=t=in:d=0.009,afade=t=out:st={duration-release}:d={release},"
                f"aecho=1:1:{tail},adelay={round(delay*1000)}:all=1[{channel}]"
            )
        body = filters[1] if filters else "[0:a]volume=1"
        end = min(.095, seconds/3)
        mix = (f"[original]{''.join(channels)}amix=inputs={len(channels)+1}:duration=first:normalize=0,"
               f"afade=t=out:st={seconds-end}:d={end}")
        filters = ["-filter_complex", ";".join([f"{body}[original]", *samples, mix])]
    command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inputs, *filters]
    if raw:
        return subprocess.run([*command, "-ar", "44100", "-ac", "2", "-f", "s16le", "-"],
                              input=pcm, check=True, stdout=subprocess.PIPE).stdout
    for extension, codec in (
        ("ogg", ["-c:a", "libopus", "-vbr", "constrained", "-b:a", "48k"]),
        ("mp3", ["-c:a", "libmp3lame", "-q:a", "7"]),
    ):
        subprocess.run([*command, *codec, str(OUT / f"{name}.{extension}")], input=pcm, check=True)


def render_sprite(engine, cue, day, foley_path, piano_path):
    family = f"{'day-' if day else ''}{cue}"
    slot_bytes = round(SPRITE_SLOTS[cue]*44100)*4
    sprite = bytearray()
    for index in range(3, 8):
        name = f"{family}-{index+2}"
        seconds, events, foley, licks = variation(cue, index, day)
        if foley:
            FOLEY[name] = foley
        if licks:
            PIANO_LICKS[name] = licks
        raw = render(engine, name, seconds, events, foley=foley_path if foley else None,
                     piano=piano_path, raw=True)
        if len(raw) > slot_bytes:
            raise ValueError(f"{name} exceeds its sprite slot ({seconds:.3f}s).")
        sprite.extend(raw.ljust(slot_bytes, b"\0"))
    for extension, codec in (
        ("ogg", ["-c:a", "libopus", "-vbr", "on", "-b:a", "48k"]),
        ("mp3", ["-c:a", "libmp3lame", "-q:a", "7"]),
    ):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", "44100",
                        "-ac", "2", "-i", "-", *codec, str(OUT / f"{family}-takes.{extension}")],
                       input=sprite, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("foley", type=pathlib.Path, help="Audio folder from Kenney's Casino Audio archive")
    parser.add_argument("piano", type=pathlib.Path, help="Salamander velocity-5 package/audio folder")
    parser.add_argument("--effects-only", action="store_true")
    parser.add_argument("--velocity9", type=pathlib.Path,
                        help="also render Vesper Waltz using this Salamander velocity-9 audio folder")
    parser.add_argument("--variations-only", action="store_true")
    parser.add_argument("--gothic", type=pathlib.Path, help="directory with the optional CC0 room foley")
    parser.add_argument("--gothic-only", action="store_true", help="rebuild only the cues with room foley")
    parser.add_argument("--sprites-only", action="store_true")
    args = parser.parse_args()
    if args.gothic_only and not args.gothic:
        parser.error("--gothic-only requires --gothic")
    with tempfile.TemporaryDirectory(prefix="rolluminati-music-") as temp:
        engine = str(pathlib.Path(temp) / "render")
        subprocess.run(["c++", "-std=c++17", "-O3", str(ROOT / "scripts" / "music-render.cpp"),
                        "-o", engine], check=True)
        if args.velocity9 and not (args.effects_only or args.variations_only or args.gothic_only or args.sprites_only):
            subprocess.run([sys.executable, str(ROOT / "scripts" / "music-vesper.py"),
                            str(args.piano), str(args.velocity9)], check=True)
        if not args.variations_only and not args.sprites_only:
            for name, cue in CUES.items():
                if not args.gothic_only or name in GOTHIC_LAYERS:
                    render(engine, name, *cue, foley=args.foley if name in FOLEY else None,
                           piano=args.piano, gothic=args.gothic)
            if not args.gothic_only:
                render(engine, "throw-soft", *CUES["throw"], foley=args.foley)
            for name, cue in DAY_CUES.items():
                filename = f"day-{name}"
                if not args.gothic_only or filename in GOTHIC_LAYERS:
                    render(engine, filename, *cue, foley=args.foley if filename in FOLEY else None,
                           gothic=args.gothic)
        for day in (False, True):
            for name in (*IMPACT_TAKES, *MUSIC_TAKES):
                for index in range(3):
                    if args.sprites_only:
                        break
                    filename = f"{'day-' if day else ''}{name}-{index+2}"
                    if args.gothic_only and filename not in GOTHIC_LAYERS:
                        continue
                    seconds, events, foley, licks = variation(name, index, day)
                    if foley:
                        FOLEY[filename] = foley
                    if licks:
                        PIANO_LICKS[filename] = licks
                    render(engine, filename, seconds, events,
                           foley=args.foley if foley else None, piano=args.piano, gothic=args.gothic)
        if not args.gothic_only and not args.variations_only:
            for day in (False, True):
                for cue in SPRITE_SLOTS:
                    render_sprite(engine, cue, day, args.foley, args.piano)
