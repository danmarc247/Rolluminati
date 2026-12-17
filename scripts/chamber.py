"""Render CC0 VSCO 2 CE performances for the Rolluminati sound banks.
Run with --fetch first to cache the specific recordings. See docs/AUDIO.md.
"""
import concurrent.futures
import pathlib
import subprocess
import sys
import urllib.parse

COMMIT = '440300901dfe9275fd84e0b7763af1f8443ae62e'
SOURCE = 'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/' + COMMIT + '/'
CACHE = pathlib.Path('.cache/chamber')
TAKES = {}
def instrument(key, pattern, choices):
    for i, word in enumerate(choices.split()):
        TAKES[key+str(i)] = pattern.format(word)+'.wav'

instrument('bell', 'Miscellania Raw/Misc 2/NepaleseBells/fx{}_main', '1_short_r01 1_short_r04 2_short_r01 2_short_r05 3_short_r02 3_short_r03')
instrument('tree', 'Percussion/BellTree_Stroke{}_v1_Sum', '1 2 3')
instrument('bronze', 'Percussion/TB_hit_{}', 'C4_v4_rr1 C5_v4_rr1 G4_v4_rr1')
instrument('gong', 'VSCO 1 Percussion/varMetal/Gong/gong_hit_{}', 'ppp pp p p_2 mp mf_3')
instrument('harp', 'Strings/Harp/KSHarp_{}_mf', 'A2 C3 E3 G3 B3 D4 F4 A4 C5 E5')
instrument('cello', 'Strings/Cello Section/pizzT/pizzT_{}_v1_RR1', 'A2 C3 D2 E3 F2 G3')
instrument('bow', 'Strings/Cello Section/susvib/susvib_{}_v1_1', 'A2 C3 D2 E3')
instrument('violin', 'Strings/Solo Violin/Arco Vib/LLVln_ArcoVib_{}_p', 'A3 C4 E4 G4 A4 C5 E5')
instrument('pluck', 'Strings/Solo Violin/Pizz/LLVln_Pizz_{}_p_RR1', 'G3 A3 C4 E4 G4 A4 C5')
instrument('flute', 'Woodwinds/Flute/expvib/LDFlute_expvib_{}_v1_1', 'A3 C4 E4 A4 C5')
instrument('breath', 'Woodwinds/Flute/stac/LDFlute_stac_{}_v1_rr1', 'A3 C4 E4 A4 C5')
instrument('drum', 'Percussion/Timpani/Timpani{}_Hit_v1_rr1_Sum', '1 2 3 4')
instrument('wood', 'Percussion/LogDrum{}_v1_rr1_Sum', 'Lo_MedM Hi_MedM')

def fetch(entry):
    key, path = entry
    file = CACHE / (key+'.wav')
    if not file.exists():
        subprocess.run(['curl','--retry','3','--max-time','55','-fsSL', SOURCE + urllib.parse.quote(path), '-o',str(file)+'.part'], check=True)
        pathlib.Path(str(file)+'.part').replace(file)

if '--fetch' in sys.argv:
    CACHE.mkdir(exist_ok=True, parents=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(fetch, TAKES.items()))
    print(f'{len(TAKES)} original recordings in {CACHE}')
    sys.exit(0)


import numpy as np
from functools import lru_cache

RATE = 32000
TARGET = pathlib.Path('public/audio')
# Primary voice, second voice, and a quiet trace of air/wood. A slash separates
# articulations. Alternate voices arrive just behind the downbeat.
# name: slot seconds, target strongest 110 ms RMS in dBFS, night, day
CUES = {
 'counter': (.72, -24, 'cello2/0/1 wood0/1 pluck0/1/2', 'pluck2/3/4 wood1/0 harp3/4/5'),
 'hit': (.88, -22, 'drum0/1/2 wood0/1 cello2/1/0', 'drum2/3/1 wood1/0 pluck0/1/2'),
 'gem': (1.36, -23, 'harp2/3/0 bell5/2/0 violin0/2', 'harp5/7/8 bell3/1/4 flute1/0'),
 'heal': (1.8, -23, 'harp0/2/3 flute0/2 violin2/4', 'harp1/5/7 flute1/0 violin3/4'),
 'victory': (2.65, -20, 'bronze0/2 harp1/3/8 violin3/5 bow1/2', 'harp3/8/5 violin5/3 flute1/4 tree1/2'),
 'defeat': (2.56, -22, 'gong2/3/4 bow2/0/1 violin0/1', 'bow1/0/3 gong0/2/1 harp1/0'),
 'wager': (1.04, -24, 'cello0/2/3 harp0/5 bell2/0', 'pluck4/2/3 harp3/1/2 tree0/2'),
 'tick': (.54, -28, 'wood0/1 cello2/0', 'pluck2/4/5 wood1/0'),
 'start': (1.95, -22, 'gong1/2/3 harp0/1/2 bow0/1', 'bronze0/1/2 harp3/7/8 breath1/0/2'),
}

# Three variations per phrase, four phrases to a reel. Positional order
# corresponds to the game's call list. Separate reels bound decode size.
CALLS = {
 'lead': (-29, 'harp3/4/2 pluck0/1', 'pluck3/4/2 breath2/1'),
 'rival': (-29, 'cello0/2/1 harp1/3', 'harp1/2/3 cello1/3'),
 'tie': (-31, 'wood0/1 cello2/4', 'wood1/0 pluck1/2'),
 'strike': (-26, 'gong0/1/2 cello2/0', 'cello5/3/4 bronze0/2'),
 'double': (-23, 'gong4/3/5 drum1/0 bow2/0', 'bronze2/0/1 drum3/2 violin3/4'),
 'draw': (-27, 'bow0/1/2 harp0/1', 'harp3/4/6 breath0/1'),
 'full': (-25, 'violin0/2/1 bell2/0', 'flute1/0/2 tree2/0'),
 'potion': (-26, 'harp0/1/3 flute0/1 bell1/3', 'flute0/2/3 harp2/7/9 bell4/5'),
 'charm': (-26, 'bell2/5/1 harp5/3', 'tree1/2/0 pluck5/4'),
 'void': (-23, 'gong0/2/4 bow2/1', 'gong3/1/5 violin0/2'),
 'feather': (-24, 'violin4/2/0 harp2/0 tree0/1', 'breath1/2/3 flute2/3/1 harp8/9'),
 'prize': (-25, 'bronze0/2/1 violin3/2', 'harp7/8/9 tree1/2 breath3/4'),
 'bust': (-25, 'drum1/2/0 gong2/3', 'cello2/4/0 drum2/3'),
 'steal': (-28, 'pluck0/2/1 cello0/2', 'breath2/0/1 pluck3/4'),
 'bank': (-26, 'harp2/0/1 bell5/2', 'harp4/5/7 pluck3/5'),
 'round': (-24, 'bronze0/2/1 bow1/0 gong2/3', 'tree0/2/1 violin4/5 harp5/7'),
 'grant': (-26, 'pluck1/2/0 harp3/4 bell0/2', 'harp7/9/8 breath0/1 tree2/1'),
 'pass': (-30, 'cello3/2/0 wood0/1', 'pluck2/1/0 harp3/2'),
 'stolen': (-26, 'violin1/0/2 cello1/0', 'breath1/0/2 violin3/4'),
 'drain': (-27, 'bow0/2/1 drum0/1', 'harp0/3/1 cello1/0'),
}

def strongest(x):
    length = min(len(x), int(RATE*.11))
    return max(1e-8, max(float(np.mean(piece**2))**.5 for piece in np.array_split(x, max(1,len(x)//length))))

@lru_cache(None)
def original(key):
    data = subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(CACHE/(key+'.wav')),
                                    '-t','3.6','-ar',str(RATE),'-ac','1','-f','f32le','-'])
    x = np.frombuffer(data,dtype='<f4').astype(float)
    start = np.argmax(abs(x) > np.max(abs(x))*.055)
    x = x[max(0,start-int(.014*RATE)):]
    return x/strongest(x)

def render(name, slot, db, score, variation, day):
    n = round(RATE*slot)
    pcm = np.zeros(n)
    rng = np.random.default_rng(5013+variation+100*int(day)+sum(map(ord,name)))
    for layer, choices in enumerate(score.split()):
        section = choices.rstrip('0123456789/')
        pool = choices[len(section):].split('/')
        key = section+pool[(variation // (1 if not layer else 2) + layer) % len(pool)]
        delay = [0,.064,.186,.272][layer] * (1.23 if not day else .84) * rng.uniform(.87,1.14)
        if name in ('tick','counter','hit','strike','double','lead','rival','tie'):
            delay *= .33
        if name in ('victory','defeat','heal','feather'):
            delay *= 2.26
        start = int((.008+delay)*RATE)
        # Keep the player's natural attack and vibrato. Recede on the
        # sustaining voice well before the final room reflection.
        x = original(key)
        rate = (.92 if section in ('tree','bell','wood') and not day else 1)*rng.uniform(.994,1.006)
        a = np.arange(n-start)*rate
        t = a/RATE
        sound = np.interp(a,np.arange(len(x)),x,right=0)
        bowed = section in ('bow','violin','flute')
        attack = .095 if bowed else (.012 if section in ('bell','tree','bronze') else .005)
        dur = min(slot*.84, (n-start)/RATE*.94)
        env = np.sin(np.minimum(1,t/attack)*np.pi/2)**2
        env *= np.cos(np.clip((t/dur-(.27 if bowed else .14))/(.73 if bowed else .86),0,1)*np.pi/2)**2
        gain = [1,.41,.224,.165][layer]*rng.uniform(.87,1.13)
        if section in ('tree','bell'):
            gain *= .38
        pcm[start:] += gain*sound*env
    # Short diffused early reflections and an exponentially decaying hall
    # response. Fourier filtering removes subsonic thumps and close-mic edge.
    room = rng.normal(size=n)
    time = np.arange(n)/RATE
    room *= np.exp(-time*(8 if not day else 11))*(time > .036)
    room *= (.18 if not day else .13)/np.linalg.norm(room)
    for lag,gain in ((.026,.071),(.044,.045),(.073,.035)):
        room[int(lag*RATE)] += gain
    room[0] = 1
    f = np.fft.rfftfreq(n*2,1/RATE)
    cutoff = 6100 if day else 5050
    colour = (1-1/(1+(f/57)**4)) / (1+(f/cutoff)**4)
    pcm = np.fft.irfft(np.fft.rfft(pcm,n*2)*np.fft.rfft(room,n*2)*colour)[:n]
    pcm *= np.sin(np.clip((slot-time-.026)/min(.34,slot*.3),0,1)*np.pi/2)**2
    pcm *= np.sin(np.clip((time-.002)/.006,0,1)*np.pi/2)**2
    pcm *= min(.426/np.max(abs(pcm)),10**((db+rng.uniform(-.62,.62))/20)/strongest(pcm))
    return pcm.astype('<f4')

def encode(file, data):
    command = ['ffmpeg','-loglevel','error','-y','-ar',str(RATE),'-ac','1','-f','f32le','-i','-']
    for suffix, codec in (('ogg','libopus'),('mp3','libmp3lame')):
        command += ['-c:a',codec,'-b:a','80k',str(TARGET/(file+'.'+suffix))]
    subprocess.run(command,input=data.tobytes(),check=True)

for day,theme in enumerate(['night','day']):
    for name,(slot,db,night,morning) in CUES.items():
        base = ('day-' if day else '')+name
        takes = [render(name,slot,db,morning if day else night,i,day) for i in range(9)]
        for i in range(4):
            encode(base+('' if not i else '-'+str(i+1)),takes[i])
        encode(base+'-takes',np.concatenate(takes[4:]))
    for reel in range(5):
        cues = list(CALLS.items())[4*reel:4*reel+4]
        tracks = [render(name,1.56,db,morning if day else night,i,day)
                  for name,(db,night,morning) in cues for i in range(3)]
        encode('chamber-'+theme+'-'+str(reel+1),np.concatenate(tracks))
    print(f'{theme}: {9*len(CUES)} cues, {3*len(CALLS)} chamber calls')

