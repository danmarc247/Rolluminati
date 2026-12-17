#!/usr/bin/env python3
"""Build the 20-second badger chewing bank from Freesound 527390's HQ preview."""

import argparse
from array import array
import hashlib
import math
from pathlib import Path
import subprocess
import sys

RATE = 48_000
SLOT = 2 * RATE
PREVIEW = 'https://cdn.freesound.org/previews/527/527390_9311684-hq.mp3'
SHA256 = '1ed037874bbabdc2583b9f513d642b8bf09ad49552cb02b9694ee9d4fa24cf60'
CREDIT = 'Badger eating peanuts by TEDAgame on Freesound, July 10, 2020, CC0 1.0.'
SOURCE = 'https://freesound.org/people/TEDAgame/sounds/527390/'
LICENSE = 'https://creativecommons.org/publicdomain/zero/1.0/'
CUTS = (
    (.070, .300), (1.490, 1.910), (2.155, 2.595), (3.050, 3.493),
    (5.225, 5.665), (7.455, 7.880), (8.440, 8.740), (9.610, 10.105),
    (12.210, 12.570), (16.938, 17.369),
)
REFLECTIONS = (
    (.019, .085), (.032, .063), (.055, .045), (.081, .033),
    (.112, .020), (.154, .012), (.214, .005), (.283, .002),
)


def decode(source):
    pcm = array('f')
    pcm.frombytes(subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(source), '-vn',
        '-af', 'highpass=f=105,lowpass=f=5700', '-ar', str(RATE),
        '-ac', '1', '-f', 'f32le', '-',
    ]))
    if sys.byteorder != 'little':
        pcm.byteswap()
    return pcm


def build(pcm):
    sprite = array('f', [0]) * (len(CUTS) * SLOT)
    previous = 0
    for index, (first, last) in enumerate(CUTS):
        begin, end = round(first * RATE), round(last * RATE)
        if not (previous <= begin < end <= len(pcm)):
            raise ValueError(f'Cut {index} is out of bounds or overlaps an earlier cut')
        previous = end
        dry = pcm[begin:end]
        for offset in range(round(.015 * RATE)):
            dry[offset] *= math.sin(offset * math.pi / (.030 * RATE)) ** 2
        for offset in range(round(.053 * RATE)):
            dry[-1-offset] *= math.sin(offset * math.pi / (.106 * RATE)) ** 2
        wet = dry + array('f', [0]) * round(.310 * RATE)
        for seconds, gain in REFLECTIONS:
            delay = round(seconds * RATE)
            for i, sample in enumerate(dry):
                wet[delay+i] += sample * gain
        peak = max(abs(sample) for sample in wet)
        rms = math.sqrt(sum(sample * sample for sample in wet) / SLOT)
        level = min(10 ** (-10.5/20) / peak, 10 ** (-35/20) / rms)
        start = index * SLOT + round(.032 * RATE)
        sprite[start:start + len(wet)] = array('f', (sample * level for sample in wet))
    if sys.byteorder != 'little':
        sprite.byteswap()
    return sprite.tobytes()


def main():
    parser = argparse.ArgumentParser(description=__doc__, epilog=f'Official preview: {PREVIEW}')
    parser.add_argument('source', type=Path, help='Local copy of the exact HQ preview')
    args = parser.parse_args()
    if hashlib.sha256(args.source.read_bytes()).hexdigest() != SHA256:
        parser.error('Source SHA-256 does not match the preview used for these cut times')
    output = Path(__file__).resolve().parents[1] / 'public' / 'audio'
    pcm = build(decode(args.source))
    for extension, options in [
        ('ogg', ['-c:a', 'libopus', '-b:a', '56k', '-vbr', 'on']),
        ('mp3', ['-c:a', 'libmp3lame', '-q:a', '5']),
    ]:
        subprocess.run([
            'ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE),
            '-ac', '1', '-i', '-', *options,
            '-metadata', 'title=Badger chewing, takes 1–10',
            '-metadata', f'comment={CREDIT} {SOURCE} Downmixed, filtered, trimmed, faded and given light room reflections.',
            '-metadata', f'license={LICENSE}',
            str(output / f'animal-3-b.{extension}'),
        ], input=pcm, check=True)


if __name__ == '__main__':
    main()
