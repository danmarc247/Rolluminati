import { Chamber, slotSeconds, type Call } from './chimes'
import { takesFor, takeShape, type GestureCue } from './wildlife'
const cueNames = [
  'click',
  'throw',
  'counter',
  'hit',
  'gem',
  'heal',
  'victory',
  'defeat',
  'wager',
  'tick',
  'start',
  'eclipse',
  'daybreak',
] as const

type Cue = (typeof cueNames)[number]
type TransitionCue = 'eclipse' | 'daybreak'
type GameplayCue = Exclude<Cue, TransitionCue> | 'throw-soft'
type GameplayAsset = GameplayCue | `day-${GameplayCue}`
type Theme = 'day' | 'night'
type SceneStage = 'home' | 'cast' | 'table' | 'result'
type ScoreScene = Exclude<SceneStage, 'result'>
type AmbienceBed = `ambience-${Theme}` | `ambience-${Theme}-bed-${2 | 3}`
type AmbienceAsset = AmbienceBed | `ambience-${Theme}-${1 | 2 | 3 | 4 | 5 | 6}`
type WildlifeAsset = `animal-${0 | 1 | 2 | 3}` | `animal-${0 | 1 | 2 | 3}-b`
type ControlAsset = `controls-${Theme}`
type DiceAsset = `dice-${Theme}-${number}`
type CueAsset =
  | GameplayAsset
  | `${GameplayAsset}-${2 | 3 | 4}`
  | `${GameplayAsset}-takes`
  | TransitionCue
  | AmbienceAsset
  | WildlifeAsset
  | ControlAsset
  | `latch-${Theme}`
  | DiceAsset
  | `chamber-${Theme}-${number}`
export type ControlKind = 'brass' | 'switch' | 'notch' | 'enter' | 'back' | 'hover'
type CueTake = { file: CueAsset; offset?: number; duration?: number }
const nightPlaylist = [
  'moonlight',
  'nocturne',
  'nocturne2',
  'nocturne3',
  'nocturne4',
  'nocturne5',
  'nocturne6',
  'nocturne7',
  'nocturne8',
  'nocturne9',
] as const
const dayPlaylist = [
  'vesper-waltz',
  'elation',
  'elation2',
  'elation3',
  'elation4',
  'elation5',
  'elation6',
  'elation7',
  'elation8',
  'elation9',
] as const
export type SoundTrack = (typeof nightPlaylist | typeof dayPlaylist)[number]

const sceneScores = {
  home: { night: 'moonlight', day: 'vesper-waltz' },
  cast: { night: 'nocturne2', day: 'elation6' },
} as const
const reservedScores = new Set<SoundTrack>(Object.values(sceneScores).flatMap(Object.values))
const duelScores = {
  night: nightPlaylist.filter((track) => !reservedScores.has(track)),
  day: dayPlaylist.filter((track) => !reservedScores.has(track)),
}
const sceneScoreDwell = 550
const sceneScoreFade = 2.8
const longRoundScore = 100

const titles: Record<SoundTrack, string> = {
  moonlight: 'Satie — Ogive No. 1',
  nocturne: 'Satie — Gnossienne No. 2',
  nocturne2: 'Satie — Sa Taille (Trois Valses distinguées)',
  nocturne3: 'Satie — Enfantillages pittoresques',
  nocturne4: 'Schumann — Romanze in F-sharp major, Op. 28 No. 2',
  nocturne5: 'Chopin — Prelude in C-sharp minor, Op. 45',
  nocturne6: 'Grieg — Album Leaf in E minor, Op. 12 No. 7',
  nocturne7: 'Mendelssohn — Song Without Words, Op. 85 No. 1',
  nocturne8: 'Scriabin — Prelude in C major, Op. 11 No. 1',
  nocturne9: 'Schubert — Impromptu in A-flat major, D. 935 No. 2',
  'vesper-waltz': 'Vesper Waltz',
  elation: 'Mendelssohn — Scherzo in E minor, Op. 16 No. 2',
  elation2: 'Joplin — Peacherine Rag',
  elation3: 'Brahms — Waltz No. 10, Op. 39',
  elation4: 'Tchaikovsky — August (Harvest), Op. 37a No. 8',
  elation5: 'Grieg — March of the Dwarfs, Op. 54 No. 3',
  elation6: 'Mendelssohn — Folk Song, Op. 53 No. 5',
  elation7: 'Joplin — Eugenia',
  elation8: 'Schubert — Hungarian Melody, D. 817',
  elation9: 'Joplin & Hayden — Something Doing',
}

type AnimalMotif = readonly (readonly [note: number, onset: number, length: number, level: number])[]
// Fox, raven, hare, badger. Each has a separate contour and register in each room.
const animalMotifs: Readonly<Record<'day' | 'night', readonly AnimalMotif[]>> = {
  day: [
    [
      [67, 0, 0.29, 0.08],
      [71, 0.074, 0.26, 0.06],
      [69, 0.166, 0.3, 0.055],
    ],
    [
      [62, 0, 0.35, 0.074],
      [69, 0.148, 0.32, 0.062],
    ],
    [
      [76, 0, 0.19, 0.073],
      [79, 0.068, 0.18, 0.056],
      [83, 0.152, 0.22, 0.05],
    ],
    [
      [53, 0, 0.36, 0.088],
      [57, 0.035, 0.36, 0.058],
      [60, 0.198, 0.32, 0.053],
    ],
  ],
  night: [
    [
      [65, 0, 0.3, 0.074],
      [68, 0.096, 0.3, 0.061],
      [72, 0.218, 0.29, 0.045],
    ],
    [
      [61, 0, 0.37, 0.07],
      [56, 0.16, 0.38, 0.069],
    ],
    [
      [73, 0, 0.19, 0.069],
      [77, 0.077, 0.19, 0.052],
      [75, 0.17, 0.27, 0.046],
    ],
    [
      [49, 0, 0.42, 0.084],
      [56, 0.07, 0.42, 0.063],
      [53, 0.22, 0.33, 0.05],
    ],
  ],
}

type MusicPlayer = {
  track: SoundTrack
  media: HTMLAudioElement
  source?: MediaElementAudioSourceNode
  fade?: GainNode
  level?: GainNode
  stopTimer?: ReturnType<typeof setTimeout>
  roomNodes?: AudioNode[]
}
type AmbienceVoice = { source: AudioBufferSourceNode; gain: GainNode }
type AmbienceRoom = { gain: GainNode; voices: Set<AmbienceVoice>; current?: AmbienceVoice }
const ambienceBeds: Record<Theme, readonly AmbienceBed[]> = {
  day: ['ambience-day', 'ambience-day-bed-2', 'ambience-day-bed-3'],
  night: ['ambience-night', 'ambience-night-bed-2', 'ambience-night-bed-3'],
}
const ambienceBlend = 8

const asset = (name: string, format: 'ogg' | 'mp3') => `/audio/${name}.${format}`

const takes = [2, 3, 4] as const
// Slot lengths in seconds, shared with the sprites in chamber.py (click and throw use music-build.py).
const spriteSlots: Record<Exclude<Cue, TransitionCue>, number> = {
  click: 0.29,
  throw: 0.73,
  counter: 0.72,
  hit: 0.88,
  gem: 1.36,
  heal: 1.8,
  victory: 2.65,
  defeat: 2.56,
  wager: 1.04,
  tick: 0.54,
  start: 1.95,
}
const playlistFor = (track: SoundTrack): readonly SoundTrack[] =>
  track === 'vesper-waltz' || track.startsWith('elation') ? dayPlaylist : nightPlaylist
const cueSpacing: Record<Cue, number> = {
  click: 90,
  throw: 460,
  counter: 195,
  hit: 180,
  gem: 220,
  heal: 220,
  victory: 1400,
  defeat: 1400,
  wager: 210,
  tick: 125,
  start: 600,
  eclipse: 250,
  daybreak: 250,
}
const transitionNotes: Record<TransitionCue, readonly (readonly [number, number, number])[]> = {
  eclipse: [
    [0.04, 49, 0.15],
    [0.14, 73, 0.19],
    [0.44, 80, 0.16],
    [0.76, 77, 0.14],
    [1.18, 75, 0.1],
  ],
  daybreak: [
    [0.02, 65, 0.21],
    [0.15, 68, 0.18],
    [0.32, 73, 0.22],
    [0.5, 75, 0.18],
    [0.68, 77, 0.17],
    [0.88, 80, 0.13],
  ],
}
const themeFadeSeconds = 3.6
const outgoingSeconds = 0.86
const bridgeStarts = 0.92
const pianoReturns = 2.49
type ThemeHandoff = { outgoing: number; bridge: number; incoming: number; end: number }
const decodedCueLimit = 28 * 1024 * 1024
// Order and duration of the six four-take families in music-controls.py.
const controlKinds: readonly ControlKind[] = ['brass', 'switch', 'notch', 'enter', 'back', 'hover']
const controlSlot = 0.64
const diceSlot = 0.92
const diceBankSize = 7
const diceBankCount = 5
const controlSpacing: Record<ControlKind, number> = {
  brass: 100,
  switch: 180,
  notch: 100,
  enter: 240,
  back: 240,
  hover: 1600,
}
const controlFallback: Record<ControlKind, readonly [number, number]> = {
  brass: [810, 0.076],
  switch: [515, 0.1],
  notch: [1080, 0.051],
  enter: [667, 0.093],
  back: [447, 0.087],
  hover: [640, 0.061],
}
const pcmBytes = (buffer: AudioBuffer) =>
  buffer.length * buffer.numberOfChannels * Float32Array.BYTES_PER_ELEMENT
const wildlife = new Set(Object.keys(import.meta.glob('/public/audio/animal-*.{ogg,mp3}')))
// Seconds to the reveal, then music, ambience, and ordinary UI gain at entry and rest.
const sceneMix: Record<
  SceneStage,
  {
    reveal: number
    music: readonly [number, number]
    room: readonly [number, number]
    ui: readonly [number, number]
  }
> = {
  home: { reveal: 0.5, music: [0.64, 0.82], room: [0.65, 1], ui: [0.68, 0.9] },
  cast: { reveal: 0.5, music: [0.61, 0.69], room: [0.57, 0.81], ui: [0.56, 0.71] },
  table: { reveal: 3, music: [0.62, 0.89], room: [0.54, 0.82], ui: [0.65, 0.82] },
  result: { reveal: 0.5, music: [0.63, 0.72], room: [0.61, 0.76], ui: [0.58, 0.77] },
}

class Sound {
  private unlocked = false
  private paused = false
  private musicEnabled = true
  private effectsEnabled = true
  private ambienceEnabled = true
  private ambienceTheme?: Theme
  private ambienceRoom?: AmbienceRoom
  private ambienceVersion = 0
  private ambienceTimer?: ReturnType<typeof setTimeout>
  private ambienceRotation?: ReturnType<typeof setTimeout>
  private accentTimer?: ReturnType<typeof setTimeout>
  private lastAccent = new Map<Theme, number>()
  private day = false
  private selectedTrack: SoundTrack = 'moonlight'
  private get track() {
    return this.selectedTrack
  }
  private set track(track: SoundTrack) {
    if (track === this.selectedTrack) return
    this.selectedTrack = track
    window.dispatchEvent(new Event('rolluminati-track'))
  }
  private activeTrack?: SoundTrack
  private players = new Map<SoundTrack, MusicPlayer>()
  private trackPositions = new Map<SoundTrack, number>()
  private preparedTrack?: SoundTrack
  private scoreTimer?: ReturnType<typeof setTimeout>
  private duelTracks = new Map<Theme, SoundTrack>()
  private duelBags = new Map<Theme, SoundTrack[]>()
  private unavailableTracks = new Set<SoundTrack>()
  private transitionSeconds = 0.28
  private strings?: HTMLAudioElement
  private stringsBus?: GainNode
  private momentum = 0
  private format?: 'ogg' | 'mp3'
  private context?: AudioContext
  private primed?: AudioContext
  private effectsBus?: GainNode
  private sceneMusic?: GainNode
  private sceneRoom?: GainNode
  private sceneUi?: GainNode
  private uiBus?: GainNode
  private latchRequest = 0
  private foregroundSpace?: GainNode
  private currentScene: SceneStage = 'home'
  private sceneStarted = -Infinity
  private coldTheme?: boolean
  private themeHandoff?: ThemeHandoff
  private pianoRoom?: AudioBuffer
  private animalWaves?: Record<'day' | 'night', PeriodicWave>
  private lastAnimal?: { id: number; day: boolean; at: number }
  private lastWhisper = -Infinity
  private foregroundBusyUntil = 0
  private whisperTake = new Map<number, number>()
  private animalPreview?: { id: number; at: number; voice?: AudioBufferSourceNode; gain?: GainNode }
  private buffers = new Map<CueAsset, Promise<AudioBuffer | undefined>>()
  private readyBuffers = new Map<CueAsset, AudioBuffer>()
  private decodedCueBytes = 0
  private transitionBus?: GainNode
  private lastTransitionCue = -Infinity
  private lastControlAt = -Infinity
  private controlTimes = new Map<ControlKind, number>()
  private controlTakes = new Map<string, number>()
  private controlVoice?: { source: AudioScheduledSourceNode; gain: GainNode }
  private chamber = new Chamber()
  private cueTimes = new Map<Cue, number>()
  private lastTakes = new Map<GameplayAsset, number>()
  private nextTakes = new Map<GameplayAsset, number>()
  private diceBags = new Map<Theme, number[]>()
  private lastDiceTake = new Map<Theme, number>()
  private generation = 0

  // Opening the platform audio device can monopolize the first gesture
  // for several frames. Pay that cost during preloading, defer all media,
  // graph connections and playback until the user's gesture.
  prepareOutput(): void {
    if (this.context || this.primed || typeof AudioContext === 'undefined' || document.hidden) return
    try {
      const idle = new AudioContext()
      this.primed = idle
      void idle.suspend().catch(() => {})
    } catch {
      // Some engines need a trusted gesture even to construct the context.
    }
  }

  private resumeOutput(): void {
    const { context } = this
    // Safari can leave the graph interrupted after the page returns.
    // A visible-page attempt may be denied, so unlock also retries on a gesture.
    if (context && !document.hidden && context.state !== 'running' && context.state !== 'closed') {
      void context.resume().catch(() => {})
    }
  }

  unlock(firstTrackIsDay?: boolean): void {
    if (!this.unlocked) {
      // A first gesture on the cover switch can open straight into its destination.
      if (firstTrackIsDay !== undefined) {
        this.track = this.scoreFor(firstTrackIsDay ? 'day' : 'night') ?? this.track
        this.coldTheme = firstTrackIsDay
      }
      const syncVisibility = () => {
        this.resumeOutput()
        this.syncEffects()
        this.syncMusic()
        this.syncAmbience()
      }
      document.addEventListener('visibilitychange', syncVisibility)
      window.addEventListener('pageshow', (event) => {
        if (event.persisted) syncVisibility()
      })
      this.unlocked = true
    }
    this.format ??= new Audio().canPlayType('audio/ogg; codecs="opus"') ? 'ogg' : 'mp3'
    if (!this.context && typeof AudioContext !== 'undefined') {
      try {
        this.context = this.primed && this.primed.state !== 'closed' ? this.primed : new AudioContext()
        this.primed = undefined
        this.resumeOutput()
        this.effectsBus = this.context.createGain()
        this.effectsBus.gain.value = this.effectsEnabled && this.audible() ? 0.45 : 0
        const compressor = this.context.createDynamicsCompressor()
        compressor.threshold.value = -23
        compressor.knee.value = 12
        compressor.ratio.value = 3
        compressor.attack.value = 0.004
        compressor.release.value = 0.12
        this.effectsBus.connect(compressor).connect(this.context.destination)
        this.sceneUi = this.context.createGain()
        // A paused table stays silent while the player adjusts the mechanism.
        this.uiBus = this.context.createGain()
        this.uiBus.gain.value = this.uiEnabled() ? 0.45 : 0
        this.sceneUi.connect(this.uiBus).connect(compressor)
        this.sceneMusic = this.context.createGain()
        this.foregroundSpace = this.context.createGain()
        this.sceneMusic.connect(this.foregroundSpace).connect(this.context.destination)
        this.sceneRoom = this.context.createGain()
        this.sceneRoom.connect(this.context.destination)
        this.applySceneMix()
        this.warmBridges()
      } catch {
        // Audio can be unavailable on devices without an active output.
      }
    } else this.resumeOutput()
    this.syncMusic()
    this.syncAmbience()
  }

  setMusic(enabled: boolean): void {
    if (this.musicEnabled === enabled) return
    this.musicEnabled = enabled
    this.syncMusic()
  }

  setTrack(track: SoundTrack): void {
    this.cancelScoreTimer()
    this.selectScore(track, sceneScoreFade)
  }

  setDay(day: boolean): void {
    // Saving unrelated settings may reapply the current mode.
    if (this.day === day && this.coldTheme === undefined) return
    this.coldTheme = undefined
    this.day = day
    this.generation++
    if (this.currentScene === 'table') this.prepareChamber()
    this.cueTimes.clear()
    this.cancelScoreTimer()
    const destination = this.scoreFor(this.theme()) ?? this.track
    if (this.context) {
      const now = this.context.currentTime
      const handoff = {
        outgoing: now + outgoingSeconds,
        bridge: now + bridgeStarts,
        incoming: now + pianoReturns,
        end: now + themeFadeSeconds,
      }
      this.themeHandoff = handoff
      this.activeTrack = undefined
      for (const [track, player] of this.players) {
        if (track !== destination && (!player.media.paused || player.stopTimer !== undefined)) {
          this.fadePlayer(player, 0, handoff.outgoing - now)
        }
      }
      if (this.uiEnabled()) {
        this.lastTransitionCue = performance.now()
        this.foregroundBusyUntil = this.lastTransitionCue + themeFadeSeconds * 1000
        this.playTransition(day ? 'daybreak' : 'eclipse', this.context, handoff)
      }
    }
    this.selectScore(destination, themeFadeSeconds, true)
    this.syncAmbience()
  }

  nextTrack(): void {
    this.cancelScoreTimer()
    const theme = this.theme()
    const next = this.scoreScene() === 'table' ? this.takeDuelScore(theme) : this.salonSuccessor(this.track)
    this.selectScore(next, themeFadeSeconds)
  }

  roundScore(): void {
    if (this.scoreScene() !== 'table' || this.activeTrack !== this.track) return
    const player = this.players.get(this.track)
    if (
      !player ||
      player.media.currentTime < longRoundScore ||
      player.media.duration - player.media.currentTime < 8
    )
      return
    this.selectScore(this.takeDuelScore(this.theme()), 4.2)
  }

  title(compact = false): string {
    if (!compact) return titles[this.track]
    const short: Partial<Record<SoundTrack, string>> = {
      nocturne2: 'Satie — Sa Taille',
      nocturne3: 'Satie — Enfantillages',
      nocturne4: 'Schumann — Romanze',
      nocturne5: 'Chopin — Prelude, Op. 45',
      nocturne6: 'Grieg — Album Leaf',
      nocturne7: 'Mendelssohn — Op. 85 № 1',
      nocturne8: 'Scriabin — Prelude № 1',
      nocturne9: 'Schubert — D. 935 № 2',
      elation: 'Mendelssohn — Scherzo',
      elation3: 'Brahms — Waltz № 10',
      elation4: 'Tchaikovsky — August',
      elation5: 'Grieg — Dwarf March',
      elation6: 'Mendelssohn — Folk Song',
      elation8: 'Schubert — D. 817',
      elation9: 'Joplin — Something Doing',
    }
    return short[this.track] ?? titles[this.track]
  }

  stage(scene: SceneStage): void {
    const before = this.scoreScene()
    this.currentScene = scene
    if (scene === 'table') this.prepareChamber()
    this.sceneStarted = performance.now()
    this.applySceneMix()
    if (before === this.scoreScene()) return
    this.cancelScoreTimer()
    // Let brief visits return to the same piece without starting another one.
    this.scoreTimer = setTimeout(() => {
      this.scoreTimer = undefined
      this.selectScore(this.scoreFor(this.theme()), sceneScoreFade)
    }, sceneScoreDwell)
  }

  private theme(): Theme {
    return this.day ? 'day' : 'night'
  }

  private scoreScene(): ScoreScene {
    return this.currentScene === 'result' ? 'table' : this.currentScene
  }

  private cancelScoreTimer(): void {
    clearTimeout(this.scoreTimer)
    this.scoreTimer = undefined
  }

  private scoreFor(theme: Theme): SoundTrack | undefined {
    const scene = this.scoreScene()
    if (scene !== 'table') {
      const signature = sceneScores[scene][theme]
      return this.unavailableTracks.has(signature) ? this.salonSuccessor(signature) : signature
    }
    const track = this.duelTracks.get(theme)
    return track && !this.unavailableTracks.has(track) ? track : this.takeDuelScore(theme)
  }

  private selectScore(track: SoundTrack | undefined, seconds: number, changingTheme = false): void {
    if (!track || (track === this.track && !changingTheme)) return
    const prepared = this.preparedTrack
    this.preparedTrack = undefined
    this.track = track
    if (prepared && prepared !== track) {
      const player = this.players.get(prepared)
      if (player?.media.paused) this.releasePlayer(player)
    }
    if (!changingTheme && this.themeHandoff && this.context) {
      if (this.context.currentTime >= this.themeHandoff.end) this.themeHandoff = undefined
      else if (this.activeTrack !== undefined && this.activeTrack !== track) {
        const outgoing = this.players.get(this.activeTrack)
        if (outgoing) this.fadePlayer(outgoing, 0, 0.18)
        this.activeTrack = undefined
      }
    }
    this.transitionSeconds = seconds
    this.syncMusic()
  }

  private applySceneMix(): void {
    if (!this.context) return
    const now = this.context.currentTime
    const elapsed = (performance.now() - this.sceneStarted) / 1000
    const { reveal, music, room, ui } = sceneMix[this.currentScene]
    const controls = [
      [this.sceneMusic, music],
      [this.sceneRoom, room],
      [this.sceneUi, ui],
    ] as const
    for (const [bus, [entrance, rest]] of controls) {
      if (!bus) continue
      const gain = bus.gain
      const current = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(current, now)
      if (elapsed < reveal) {
        gain.linearRampToValueAtTime(entrance, now + 0.13)
        gain.setValueAtTime(entrance, now + Math.max(0.13, reveal - elapsed - 0.13))
      }
      gain.linearRampToValueAtTime(rest, now + Math.max(0.22, reveal - elapsed + 0.52))
    }
  }

  private makeForegroundSpace(): void {
    if (!this.foregroundSpace || !this.context) return
    const now = this.context.currentTime
    const gain = this.foregroundSpace.gain
    const current = gain.value
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(current, now)
    gain.linearRampToValueAtTime(0.87, now + 0.1)
    gain.linearRampToValueAtTime(1, now + 0.52)
  }

  animal(id: number, strength = 1): void {
    const { context, effectsBus } = this
    const theme = this.day ? 'day' : 'night'
    const motif = animalMotifs[theme][id]
    if (!motif || !Number.isInteger(id) || !context || !effectsBus || !this.effectsEnabled || !this.audible())
      return
    const now = performance.now()
    const previous = this.lastAnimal
    if (previous && now - previous.at < (id === previous.id && this.day === previous.day ? 820 : 285)) return
    this.lastAnimal = { id, day: this.day, at: now }
    this.makeForegroundSpace()
    this.animalWaves ??= {
      day: context.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.34, 0.18, 0.07])),
      night: context.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.17, 0.1, 0.032])),
    }

    const bus = context.createGain()
    bus.connect(effectsBus)
    const reflection = context.createDelay()
    reflection.delayTime.value = this.day ? 0.054 : 0.086
    const reflectionLevel = context.createGain()
    reflectionLevel.gain.value = this.day ? 0.12 : 0.18
    bus.connect(reflection).connect(reflectionLevel).connect(effectsBus)
    for (const [index, [note, onset, length, level]] of motif.entries()) {
      const start = context.currentTime + onset
      const voice = context.createOscillator()
      voice.setPeriodicWave(this.animalWaves[theme])
      voice.frequency.value = 440 * 2 ** ((note - 69) / 12)
      const envelope = context.createGain()
      envelope.gain.setValueAtTime(0, start)
      envelope.gain.linearRampToValueAtTime(level * strength, start + 0.025)
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + length)
      voice.connect(envelope).connect(bus)
      voice.start(start)
      voice.stop(start + length)
      voice.onended = () => {
        voice.disconnect()
        envelope.disconnect()
        if (index === motif.length - 1)
          setTimeout(() => {
            bus.disconnect()
            reflection.disconnect()
            reflectionLevel.disconnect()
          }, 155)
      }
    }
  }

  previewAnimal(id: number): void {
    if (id !== 0 && id !== 1 && id !== 2 && id !== 3) return
    const { context, effectsBus, generation } = this
    if (!context || !effectsBus || !this.effectsEnabled || !this.audible()) return
    const at = performance.now()
    const previous = this.animalPreview
    if (previous?.id === id && at - previous.at < 850) return
    if (previous?.voice && previous.gain) {
      const time = context.currentTime
      const envelope = previous.gain.gain
      if (typeof envelope.cancelAndHoldAtTime === 'function') envelope.cancelAndHoldAtTime(time)
      else {
        const level = envelope.value
        envelope.cancelScheduledValues(time)
        envelope.setValueAtTime(level, time)
      }
      envelope.linearRampToValueAtTime(0, time + 0.14)
      previous.voice.stop(time + 0.14)
    }
    const request: NonNullable<Sound['animalPreview']> = { id, at }
    this.animalPreview = request
    this.animal(id, 0.29)
    const day = this.day
    const scene = this.currentScene
    const files = this.wildlifeFiles(id)
    if (!files.length) return
    const pool = takesFor(id, files.length * 10, this.whisperTake.get(id))
    const take = pool[Math.floor(Math.random() * pool.length)]
    void this.buffer(files[Math.floor(take / 10)], context)
      .then((sample) => {
          if (
            !sample ||
            this.animalPreview !== request ||
            this.generation !== generation ||
            scene !== this.currentScene ||
            day !== this.day ||
            !this.audible() ||
            !this.effectsEnabled ||
            performance.now() - at > 850
          )
            return
          const offset = (take % 10) * 2
          const { balance } = takeShape(sample.getChannelData(0), sample.sampleRate, offset)
          this.whisperTake.set(id, take)
          this.playWildlife(sample, offset, context.currentTime, 0.46 * balance, context, effectsBus, request)
      })
      .catch(() => {})
  }

  private wildlifeFiles(id: 0 | 1 | 2 | 3) {
    return ([`animal-${id}`, `animal-${id}-b`] as const).filter(
      (file) => wildlife.has(`/public/audio/${file}.ogg`) || wildlife.has(`/public/audio/${file}.mp3`),
    )
  }

  whisper(id: number, gesture?: GestureCue): void {
    if (id !== 0 && id !== 1 && id !== 2 && id !== 3) return
    const { context, effectsBus, generation } = this
    const now = performance.now()
    if (
      !context ||
      !effectsBus ||
      !this.effectsEnabled ||
      !this.audible() ||
      now - this.lastWhisper < (gesture ? 16_000 : 6800) ||
      (gesture && now - this.sceneStarted < 9000) ||
      now < this.foregroundBusyUntil
    )
      return
    const files = this.wildlifeFiles(id)
    if (!files.length) return
    const pool = takesFor(id, files.length * 10, this.whisperTake.get(id), gesture?.accent)
    const take = pool[Math.floor(Math.random() * pool.length)]
    const file = files[Math.floor(take / 10)]
    this.lastWhisper = now
    const scene = this.currentScene
    const day = this.day
    const eligible = () =>
      this.generation === generation &&
      this.currentScene === scene &&
      this.day === day &&
      this.audible() &&
      this.effectsEnabled &&
      performance.now() >= this.foregroundBusyUntil &&
      (!gesture || gesture.active())
    void this.buffer(file, context)
      .then(async (sample) => {
        if (!sample || !eligible()) return
        const offset = (take % 10) * 2
        const { centerMs, balance } = takeShape(sample.getChannelData(0), sample.sampleRate, offset)
        // The strongest part of the sound should coincide with the pose.
        // Leave the final few ms to the audio clock. Skip a stale download
        // or a gesture superseded by a hit, menu, blink or scene change.
        const target = now + (gesture ? Math.max(0, gesture.peakMs - centerMs) : 0)
        const wait = target - performance.now()
        if (wait > 45) await new Promise((resolve) => setTimeout(resolve, wait - 32))
        const remaining = target - performance.now()
        if (!eligible() || remaining < (gesture ? -90 : -340)) return
        this.whisperTake.set(id, take)
        const time = context.currentTime + Math.max(0, remaining / 1000)
        const alongsideMotif = this.lastAnimal && now - this.lastAnimal.at < 650
        const level = (gesture ? 0.115 : alongsideMotif ? 0.14 : 0.20) * balance
        this.playWildlife(sample, offset, time, level, context, effectsBus)
      })
      .catch(() => {})
  }

  private playWildlife(
    sample: AudioBuffer,
    offset: number,
    time: number,
    level: number,
    context: AudioContext,
    effectsBus: GainNode,
    preview?: NonNullable<Sound['animalPreview']>,
  ): void {
    const voice = context.createBufferSource()
    voice.buffer = sample
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = this.day ? 4500 : 3600
    const gain = context.createGain()
    gain.gain.setValueAtTime(0, time)
    gain.gain.setTargetAtTime(level, time, 0.032)
    gain.gain.setValueAtTime(level, time + 1.55)
    gain.gain.linearRampToValueAtTime(0, time + 2)
    const reflection = context.createDelay()
    reflection.delayTime.value = 0.071
    const wet = context.createGain()
    wet.gain.value = 0.145
    voice.connect(filter).connect(gain).connect(effectsBus)
    gain.connect(reflection).connect(wet).connect(effectsBus)
    voice.onended = () => {
      if (preview) {
        preview.voice = undefined
        preview.gain = undefined
      }
      voice.disconnect()
      filter.disconnect()
      gain.disconnect()
      setTimeout(() => {
        reflection.disconnect()
        wet.disconnect()
      }, 100)
    }
    voice.start(time, offset, 2)
    if (preview) {
      preview.voice = voice
      preview.gain = gain
    }
  }

  intensity(value: number): void {
    this.momentum = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
    this.updateStringsLevel()
    if (this.context) {
      for (const [track, player] of this.players) {
        player.level?.gain.setTargetAtTime(this.musicLevel(track), this.context.currentTime, 1.65)
      }
    }
  }

  setEffects(enabled: boolean): void {
    if (this.effectsEnabled === enabled) return
    this.effectsEnabled = enabled
    this.syncEffects()
    if (enabled) this.warmBridges()
    this.syncAmbience()
  }

  setAmbience(enabled: boolean): void {
    if (this.ambienceEnabled === enabled) return
    this.ambienceEnabled = enabled
    this.syncAmbience()
  }

  private uiEnabled(): boolean {
    return this.effectsEnabled && document.visibilityState !== 'hidden'
  }

  latch(open: boolean): void {
    const { context, sceneUi } = this
    if (!context || !sceneUi || !this.uiEnabled()) return
    const theme = this.day ? 'day' : 'night'
    const key = theme + (open ? ':pull' : ':seat')
    const last = this.controlTakes.get(key)
    const take = last === undefined ? Number(Math.random() < 0.5) : 1 - last
    this.controlTakes.set(key, take)
    const request = ++this.latchRequest
    this.lastControlAt = performance.now()
    const file = `latch-${theme}` as const
    // Warm subsequent switches without layering a second tap on the latch.
    void this.buffer(`controls-${theme}`, context)
    const play = (sample?: AudioBuffer) => {
      if (request !== this.latchRequest || !this.uiEnabled()) return
      this.latchRequest++
      const when = context.currentTime
      if (sample) {
        const pin = context.createBufferSource()
        pin.buffer = sample
        const level = context.createGain()
        level.gain.value = 0.75
        pin.connect(level).connect(sceneUi)
        pin.onended = () => {
          pin.disconnect()
          level.disconnect()
        }
        pin.start(when, ((open ? 0 : 2) + take) * 0.8, 0.8)
        return
      }
      // A slow connection must never deliver a delayed door slam. Reproduce
      // the pin and its answering knock softly at the same point in the ease.
      const contacts = open ? [1160, 496] : [298, 875]
      contacts.forEach((f, index) => {
        const t = when + index * (take ? 0.117 : 0.085)
        const pin = context.createOscillator(),
          level = context.createGain()
        const hz = f * (theme === 'day' ? 1.21 : 0.9) * (take ? 1.07 : 1)
        pin.type = 'triangle'
        pin.frequency.setValueAtTime(hz, t)
        pin.frequency.exponentialRampToValueAtTime(hz * 0.53, t + 0.052)
        level.gain.setValueAtTime(0.0001, t)
        level.gain.exponentialRampToValueAtTime(0.053, t + 0.003)
        level.gain.exponentialRampToValueAtTime(0.0001, t + 0.095)
        pin.connect(level).connect(sceneUi)
        pin.onended = () => {
          pin.disconnect()
          level.disconnect()
        }
        pin.start(t)
        pin.stop(t + 0.098)
      })
    }
    const ready = this.readyBuffers.get(file)
    if (ready) return play(ready)
    const deadline = window.setTimeout(() => play(), 115)
    void this.buffer(file, context).then((sample) => {
      window.clearTimeout(deadline)
      play(sample)
    })
  }

  control(kind: ControlKind): void {
    const { context, effectsBus } = this
    if (!context || !effectsBus || !this.uiEnabled()) return
    const now = performance.now()
    const hover = kind === 'hover'
    if (
      now - this.lastControlAt < (hover ? 720 : 92) ||
      now - (this.controlTimes.get(kind) ?? -Infinity) < controlSpacing[kind]
    )
      return
    if ((hover || kind === 'notch') && now < this.foregroundBusyUntil) return

    if (!hover) this.lastControlAt = now
    this.controlTimes.set(kind, now)
    const theme = this.day ? 'day' : 'night'
    const filename: ControlAsset = `controls-${theme}`
    const sample = this.readyBuffers.get(filename)
    // Warm the themed sprite on use only. An immediate soft tap covers the
    // first activation when the recorded take has not arrived yet.
    void this.buffer(filename, context)
    if (!sample && hover) return

    const when = context.currentTime
    const previous = this.controlVoice
    if (previous) {
      previous.gain.gain.setTargetAtTime(0, when, 0.012)
      previous.source.stop(when + 0.05)
    }

    const gain = context.createGain()
    const volume = now < this.foregroundBusyUntil ? 0.65 : 0.88
    gain.gain.value = volume
    gain.connect(this.sceneUi ?? effectsBus)
    const source = sample ? context.createBufferSource() : context.createOscillator()
    const voice = { source, gain }
    this.controlVoice = voice
    source.connect(gain)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (this.controlVoice === voice) this.controlVoice = undefined
    }

    if (sample && source instanceof AudioBufferSourceNode) {
      source.buffer = sample
      const key = `${theme}:${kind}`
      const previousTake = this.controlTakes.get(key)
      const take =
        previousTake === undefined
          ? Math.floor(Math.random() * 4)
          : (previousTake + 1 + Math.floor(Math.random() * 3)) % 4
      this.controlTakes.set(key, take)
      source.start(when, (4 * controlKinds.indexOf(kind) + take) * controlSlot, controlSlot)
    } else if (source instanceof OscillatorNode) {
      const [frequency, duration] = controlFallback[kind]
      source.type = 'sine'
      source.frequency.setValueAtTime(frequency * (this.day ? 1.13 : 1), when)
      source.frequency.exponentialRampToValueAtTime(frequency * 0.68, when + duration)
      gain.gain.setValueAtTime(0.0001, when)
      gain.gain.exponentialRampToValueAtTime(0.067 * volume, when + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration)
      source.start(when)
      source.stop(when + duration)
    }
  }

  suspend(paused: boolean): void {
    if (this.paused === paused) return
    this.paused = paused
    this.syncEffects()
    this.syncMusic()
    this.syncAmbience()
  }

  private progressAt = 0
  progress(fraction: number): void {
    const { context, effectsBus } = this
    if (!context || !effectsBus || !this.effectsEnabled || !this.audible()) return
    const when = Math.max(this.progressAt, context.currentTime)
    const note = [55, 62, 67, 70, 74][Math.max(0, Math.min(4, Math.round(fraction * 4)))]
    this.progressAt = when + 0.115
    for (const partial of [1, 2.01, 3.98]) {
      const tone = context.createOscillator(),
        envelope = context.createGain()
      tone.frequency.value = 440 * 2 ** ((note - 69) / 12) * partial
      envelope.gain.setValueAtTime(0, when)
      envelope.gain.linearRampToValueAtTime(0.043 / (partial * partial), when + 0.016)
      envelope.gain.exponentialRampToValueAtTime(0.00001, when + 0.77 / partial)
      tone.connect(envelope).connect(effectsBus)
      tone.onended = () => {
        tone.disconnect()
        envelope.disconnect()
      }
      tone.start(when)
      tone.stop(when + 0.8 / partial)
    }
  }

  private prepareChamber() {
    if (!this.effectsEnabled || !this.context || !this.unlocked) return
    const theme = this.theme()
    void this.buffer(`chamber-${theme}-1`, this.context)
    void this.buffer(theme === 'day' ? 'day-tick' : 'tick', this.context)
    void this.buffer(theme === 'day' ? 'day-start' : 'start', this.context)
  }

  accent(call: Call, strength = 1): void {
    const { context, effectsBus } = this
    if (!context || !effectsBus || !this.effectsEnabled || !this.audible()) return
    if (
      (call === 'lead' || call === 'rival' || call === 'tie') &&
      this.lastTransitionCue > performance.now() - 1500
    )
      return
    const cue = this.chamber.cue(call, context.currentTime)
    if (!cue) return
    const generation = this.generation
    const requested = performance.now()
    const theme = this.theme()
    void this.buffer(`chamber-${theme}-${cue.reel}`, context).then((sample) => {
      if (!sample || this.generation !== generation || !this.effectsEnabled || !this.audible() ||
          performance.now() - requested > 250) return
      const source = context.createBufferSource()
      const trim = context.createGain()
      const pan = context.createStereoPanner()
      source.buffer = sample
      pan.pan.value = cue.pan
      trim.gain.value = Math.max(.2, Math.min(strength, 1.25))
      source.connect(trim).connect(pan).connect(effectsBus)
      source.onended = () => {
        source.disconnect()
        trim.disconnect()
        pan.disconnect()
      }
      source.start(0, cue.offset, slotSeconds)
    })
  }

  cue(name: Cue, strength = 1): void {
    // The visual callers cue before saving the new palette. Begin the audible
    // timeline in setDay, once the new palette is committed.
    if (name === 'eclipse' || name === 'daybreak') {
      if (this.context && this.uiEnabled()) void this.buffer(name, this.context)
      return
    }
    const { context, effectsBus, generation } = this
    if (!context || !effectsBus || !this.effectsEnabled || !this.audible()) return
    const requested = performance.now()
    if (name === 'click' && requested - this.lastControlAt < 120) return
    if (requested - (this.cueTimes.get(name) ?? -Infinity) < cueSpacing[name]) return
    this.cueTimes.set(name, requested)
    if (name === 'throw') {
      const dedicated = this.diceTake(context)
      if (dedicated) {
        this.playGameplayCue(name, dedicated.sample, context, effectsBus, dedicated.offset, diceSlot)
        return
      }
    }
    const bank = this.day ? 'day-' : ''
    const base: GameplayAsset = `${bank}${name}`
    const choices: CueTake[] = [{ file: base }]
    if (name === 'throw') choices.push({ file: `${bank}throw-soft` })
    for (const take of takes) choices.push({ file: `${base}-${take}` })
    const slot = spriteSlots[name]
    for (let index = 0; index < 5; index++) {
      choices.push({ file: `${base}-takes`, offset: index * slot, duration: slot })
    }
    const prior = this.lastTakes.get(base)
    const next = this.nextTakes.get(base) ?? 0
    const offsets = Array.from({ length: choices.length }, (_, step) => (next + step) % choices.length)
    const index = offsets.find((i) => i !== prior && this.readyBuffers.has(choices[i].file)) ?? prior ?? 0
    const chosen = choices[index]
    if (index === next || prior === undefined) {
      this.nextTakes.set(base, (index + 1) % choices.length)
    }
    const upcoming = choices[this.nextTakes.get(base) ?? 0]
    if (upcoming.file !== chosen.file) void this.buffer(upcoming.file, context)
    void this.buffer(chosen.file, context)
      .then((sample) => {
        if (
          !sample ||
          this.generation !== generation ||
          !this.effectsEnabled ||
          !this.audible() ||
          performance.now() - requested > 220
        )
          return
        if (name === 'click' && this.lastControlAt >= requested) return
        this.lastTakes.set(base, index)
        this.playGameplayCue(name, sample, context, effectsBus, chosen.offset, chosen.duration, strength)
      })
      .catch(() => {})
  }

  private diceTake(context: AudioContext): { sample: AudioBuffer; offset: number } | undefined {
    const theme = this.day ? 'day' : 'night'
    let bag = this.diceBags.get(theme)
    if (!bag?.length) {
      const banks = Array.from({ length: diceBankCount }, (_, index) => index)
      const shuffle = (values: number[]) => {
        for (let index = values.length - 1; index > 0; index--) {
          const target = Math.floor(Math.random() * (index + 1))
          ;[values[index], values[target]] = [values[target], values[index]]
        }
        return values
      }
      bag = shuffle(banks).flatMap((bank) =>
        shuffle(Array.from({ length: diceBankSize }, (_, index) => bank * diceBankSize + index)),
      )
      if (bag[0] === this.lastDiceTake.get(theme)) {
        ;[bag[0], bag[1]] = [bag[1], bag[0]]
      }
      this.diceBags.set(theme, bag)
    }
    const bank = Math.floor(bag[0] / diceBankSize)
    const filename: DiceAsset = `dice-${theme}-${bank + 1}`
    const sample = this.readyBuffers.get(filename)
    void this.buffer(filename, context)
    if (!sample) return

    const index = bag.shift()!
    this.lastDiceTake.set(theme, index)
    // Load the following bank as the last couple of takes in this one play.
    const next = bag[1]
    if (next !== undefined && Math.floor(next / diceBankSize) !== bank) {
      void this.buffer(`dice-${theme}-${Math.floor(next / diceBankSize) + 1}`, context)
    }
    return { sample, offset: (index % diceBankSize) * diceSlot }
  }

  private playGameplayCue(
    name: Cue,
    sample: AudioBuffer,
    context: AudioContext,
    effectsBus: GainNode,
    offset?: number,
    duration?: number,
    strength = 1,
  ): void {
    // The cold-start throw mixes are denser than the 35 felt recordings.
    // Trim those while the first bank decodes. Keep a little extra space
    // under an overlapping counter, where metal and wood share transients.
    const level =
      name === 'throw'
        ? duration === diceSlot
          ? 0.94
          : 0.63
        : Number.isFinite(strength)
          ? Math.min(1.4, Math.max(0, strength))
          : 1
    if (level === 0) return
    if (name === 'throw' || name === 'counter') this.makeForegroundSpace()
    if (name !== 'click' && name !== 'tick') this.foregroundBusyUntil = performance.now() + 530
    const source = context.createBufferSource()
    source.buffer = sample
    const output = name === 'click' || name === 'tick' ? (this.sceneUi ?? effectsBus) : effectsBus
    const trim = level === 1 ? undefined : context.createGain()
    if (trim) {
      trim.gain.value = level
      source.connect(trim).connect(output)
    } else source.connect(output)
    source.onended = () => {
      source.disconnect()
      trim?.disconnect()
    }
    if (offset === undefined) source.start()
    else source.start(0, offset, duration)
  }

  private buffer(name: CueAsset, context: AudioContext): Promise<AudioBuffer | undefined> {
    const cached = this.buffers.get(name)
    if (cached) {
      const sample = this.readyBuffers.get(name)
      if (sample) {
        this.readyBuffers.delete(name)
        this.readyBuffers.set(name, sample)
      }
      return cached
    }
    const preferred = this.format ?? 'mp3'
    const wildlifeFile = name.startsWith('animal-')
    const available = (format: 'ogg' | 'mp3') =>
      !wildlifeFile || wildlife.has(`/public/audio/${name}.${format}`)
    const format = available(preferred) ? preferred : preferred === 'ogg' ? 'mp3' : 'ogg'
    const loading = this.decode(name, format, context)
      .catch(() => (format === 'ogg' && available('mp3') ? this.decode(name, 'mp3', context) : undefined))
      .then((sample) => {
        if (!sample) this.buffers.delete(name)
        else {
          this.readyBuffers.set(name, sample)
          this.decodedCueBytes += pcmBytes(sample)
          for (const [oldName, oldSample] of this.readyBuffers) {
            if (this.decodedCueBytes <= decodedCueLimit) break
            if (oldName === 'eclipse' || oldName === 'daybreak') continue
            // A running source keeps its own reference until playback ends.
            this.readyBuffers.delete(oldName)
            this.buffers.delete(oldName)
            this.decodedCueBytes -= pcmBytes(oldSample)
          }
        }
        return sample
      })
      .catch(() => {
        this.buffers.delete(name)
        return undefined
      })
    this.buffers.set(name, loading)
    return loading
  }

  private warmBridges(): void {
    if (!this.context || !this.effectsEnabled) return
    void this.buffer('daybreak', this.context)
    void this.buffer('eclipse', this.context)
  }

  private playTransition(name: TransitionCue, context: AudioContext, handoff: ThemeHandoff): void {
    const output = this.uiBus ?? this.effectsBus
    if (!output) return
    this.transitionBus?.gain.setTargetAtTime(0, context.currentTime, 0.032)
    let fired = false
    const schedule = (sample?: AudioBuffer) => {
      if (fired || this.themeHandoff !== handoff || !this.uiEnabled()) return
      fired = true
      const start = Math.max(context.currentTime, handoff.bridge)
      if (start >= handoff.incoming) return
      const bus = context.createGain()
      this.transitionBus = bus
      bus.gain.setValueAtTime(1, start)
      bus.gain.setValueAtTime(1, Math.max(start, handoff.incoming - 0.13))
      bus.gain.linearRampToValueAtTime(0, handoff.end)
      bus.connect(output)
      const finish = () => {
        bus.disconnect()
        if (this.transitionBus === bus) this.transitionBus = undefined
      }

      if (sample) {
        const source = context.createBufferSource()
        source.buffer = sample
        source.connect(bus)
        source.onended = finish
        source.start(start)
        source.stop(handoff.end + 0.015)
        return
      }

      const tone = context.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.3, 0.12, 0.035]))
      const notes = transitionNotes[name]
      for (const [index, [delay, key, level]] of notes.entries()) {
        const onset = start + delay
        const oscillator = context.createOscillator()
        const envelope = context.createGain()
        oscillator.setPeriodicWave(tone)
        oscillator.frequency.value = 440 * 2 ** ((key - 69) / 12)
        envelope.gain.setValueAtTime(0, onset)
        envelope.gain.linearRampToValueAtTime(level, onset + 0.031)
        envelope.gain.exponentialRampToValueAtTime(0.0001, onset + 1.25)
        oscillator.connect(envelope).connect(bus)
        oscillator.start(onset)
        oscillator.stop(onset + 1.26)
        if (index === notes.length - 1) oscillator.onended = finish
      }
    }

    const ready = this.readyBuffers.get(name)
    if (ready) {
      schedule(ready)
      return
    }
    // A cold gesture has the outgoing fade in which to fetch and decode. Use
    // the local voicing only if both encodings miss the bridge's entry.
    const fallback = setTimeout(schedule, Math.max(0, handoff.bridge - context.currentTime) * 1000)
    void this.buffer(name, context).then((sample) => {
      if (!sample) return
      clearTimeout(fallback)
      schedule(sample)
    })
  }

  private async decode(name: CueAsset, format: 'ogg' | 'mp3', context: AudioContext): Promise<AudioBuffer> {
    const response = await fetch(asset(name, format))
    if (!response.ok) throw new Error(`Audio request failed: ${response.status}`)
    return context.decodeAudioData(await response.arrayBuffer())
  }

  private syncAmbience(): void {
    const context = this.context
    if (!this.unlocked || !context) return
    const theme: Theme | undefined =
      this.coldTheme === undefined && this.ambienceEnabled && this.audible()
        ? this.day
          ? 'day'
          : 'night'
        : undefined
    if (theme === this.ambienceTheme) return
    this.ambienceTheme = theme
    const version = ++this.ambienceVersion
    clearTimeout(this.ambienceTimer)
    clearTimeout(this.ambienceRotation)
    clearTimeout(this.accentTimer)
    const previous = this.ambienceRoom
    this.ambienceRoom = undefined
    if (previous) {
      const time = context.currentTime
      previous.gain.gain.setTargetAtTime(0, time, 0.27)
      for (const voice of previous.voices) voice.source.stop(time + 1.5)
    }
    if (!theme) return
    const filename = ambienceBeds[theme][0]
    // Let the first gesture start its music and UI cue before decoding a room bed.
    const delay = this.readyBuffers.has(filename) ? 0 : 1400
    this.ambienceTimer = setTimeout(async () => {
      const sample = await this.buffer(filename, context)
      if (!sample || version !== this.ambienceVersion) return
      const gain = context.createGain()
      gain.gain.value = 0
      gain.connect(this.sceneRoom ?? context.destination)
      const room: AmbienceRoom = { gain, voices: new Set() }
      this.ambienceRoom = room
      this.playAmbienceBed(context, room, sample)
      gain.gain.setTargetAtTime(theme === 'day' ? 0.24 : 0.28, context.currentTime, 0.65)
      this.rotateAmbienceBed(theme, context, room, version, 1)
      this.scheduleAccent(theme, context, version, 6_000)
    }, delay)
  }

  private playAmbienceBed(context: AudioContext, room: AmbienceRoom, sample: AudioBuffer): void {
    const time = context.currentTime
    const source = context.createBufferSource()
    const gain = context.createGain()
    const previous = room.current
    const voice = { source, gain }
    source.buffer = sample
    source.loop = true
    gain.gain.setValueAtTime(previous ? 0 : 1, time)
    if (previous) {
      const end = time + ambienceBlend
      gain.gain.linearRampToValueAtTime(1, end)
      previous.gain.gain.setValueAtTime(1, time)
      previous.gain.gain.linearRampToValueAtTime(0, end)
      previous.source.stop(end)
    }
    room.voices.add(voice)
    room.current = voice
    source.connect(gain).connect(room.gain)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      room.voices.delete(voice)
      if (this.ambienceRoom !== room && !room.voices.size) room.gain.disconnect()
    }
    source.start(time, Math.random() * sample.duration)
  }

  private rotateAmbienceBed(
    theme: Theme,
    context: AudioContext,
    room: AmbienceRoom,
    version: number,
    index: number,
  ): void {
    const beds = ambienceBeds[theme]
    this.ambienceRotation = setTimeout(async () => {
      if (version !== this.ambienceVersion) return
      const sample = await this.buffer(beds[index], context)
      if (version !== this.ambienceVersion) return
      if (sample) this.playAmbienceBed(context, room, sample)
      this.rotateAmbienceBed(theme, context, room, version, (index + 1) % beds.length)
    }, 45_000 + Math.random() * 30_000)
  }

  private scheduleAccent(theme: Theme, context: AudioContext, version: number, minimum: number): void {
    this.accentTimer = setTimeout(
      async () => {
        if (version !== this.ambienceVersion) return
        const last = this.lastAccent.get(theme)
        const choices = ([1, 2, 3, 4, 5, 6] as const).filter((choice) => choice !== last)
        const choice = choices[Math.floor(Math.random() * choices.length)]
        const sample = await this.buffer(`ambience-${theme}-${choice}`, context)
        if (version !== this.ambienceVersion || !this.ambienceRoom) return
        if (sample) {
          this.lastAccent.set(theme, choice)
          const source = context.createBufferSource()
          source.buffer = sample
          // Keep the room on its own fader, independent of character voices.
          // Quieter distant recordings get back a little presence before the room bus.
          const space = context.createGain()
          const now = context.currentTime
          const end = now + sample.duration
          space.gain.setValueAtTime(0, now)
          space.gain.linearRampToValueAtTime(
            choice > 3 ? 1.84 : 1,
            now + Math.min(0.38, sample.duration * 0.18),
          )
          space.gain.setTargetAtTime(0, end - Math.min(0.81, sample.duration * 0.29), 0.16)
          source.connect(space).connect(this.ambienceRoom.gain)
          source.onended = () => {
            source.disconnect()
            space.disconnect()
          }
          source.start()
        }
        this.scheduleAccent(theme, context, version, 15_000)
      },
      minimum + Math.random() * 10_000,
    )
  }

  private syncEffects(): void {
    this.generation++
    if (this.uiBus && this.context) {
      this.uiBus.gain.setTargetAtTime(this.uiEnabled() ? 0.45 : 0, this.context.currentTime, 0.018)
      if (!this.uiEnabled()) this.latchRequest++
    }
    if (this.effectsBus && this.context) {
      this.effectsBus.gain.setTargetAtTime(
        this.effectsEnabled && this.audible() ? 0.45 : 0,
        this.context.currentTime,
        0.018,
      )
    }
  }

  private audible(): boolean {
    return !this.paused && document.visibilityState !== 'hidden'
  }

  private syncMusic(): void {
    if (!this.unlocked) return
    if (!this.musicEnabled || !this.audible()) {
      if (this.activeTrack !== undefined) {
        this.activeTrack = undefined
        for (const player of this.players.values()) this.fadePlayer(player, 0, 0.15)
      } else {
        for (const player of this.players.values()) {
          if (player.stopTimer === undefined && !player.media.paused) this.fadePlayer(player, 0, 0.15)
        }
      }
      return
    }

    const player = this.players.get(this.track) ?? this.createPlayer(this.track)
    if (player.media.paused) {
      if (player.media.ended) player.media.currentTime = 0
      void player.media.play().catch(() => {})
    } else if (player.media.readyState >= 3) this.activate(this.track)
  }

  private activate(track: SoundTrack): void {
    if (track !== this.track || !this.musicEnabled || !this.audible()) return
    // The destination may be pre-playing behind zero gain in the original click.
    // Release that hold only when the cover actually changes state.
    if (this.coldTheme !== undefined) return
    const player = this.players.get(track)
    if (player) player.media.loop = this.scoreScene() !== 'table' && this.scoreFor(this.theme()) === track
    if (this.activeTrack !== track) {
      const handoff = this.themeHandoff
      const now = this.context?.currentTime
      const outgoing = this.activeTrack
      this.activeTrack = track
      if (handoff && now !== undefined) {
        if (player) {
          this.fadePlayer(
            player,
            1,
            Math.max(0.3, handoff.end - now),
            Math.max(0, handoff.incoming - now),
            Math.max(0, handoff.outgoing - now),
          )
        }
        if (now >= handoff.end) this.themeHandoff = undefined
        if (track === 'moonlight') this.syncStrings(true)
        return
      }
      const seconds = outgoing === undefined ? 0.3 : this.transitionSeconds
      const gap = outgoing === undefined ? undefined : seconds / 2
      for (const [candidate, player] of this.players) {
        if (candidate !== track && player.media.paused && player.stopTimer === undefined) {
          this.releasePlayer(player)
        } else {
          this.fadePlayer(player, candidate === track ? 1 : 0, seconds, gap)
        }
      }
    }
    if (track === 'moonlight') this.syncStrings(true)
  }

  private fadePlayer(
    player: MusicPlayer,
    target: number,
    seconds: number,
    midpoint?: number,
    quietBy?: number,
  ): void {
    if (player.stopTimer !== undefined) clearTimeout(player.stopTimer)
    player.stopTimer = undefined
    if (!player.fade || !this.context) {
      if (target === 0) {
        player.media.pause()
        this.releasePlayer(player)
      } else player.media.volume = this.musicLevel(player.track)
      return
    }
    const now = this.context.currentTime
    const gain = player.fade.gain
    const current = gain.value
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(current, now)
    const end = target === 0 && midpoint !== undefined ? midpoint : seconds
    // Both pieces reach silence at the handover. This avoids stacking unrelated
    // piano chords, and the room layer carries through the center of the fade.
    if (target === 1 && midpoint !== undefined) {
      // A quick reversal can bring back a piece still fading out. Finish
      // muting it before the bridge and hold it quiet through the full dip.
      if (quietBy !== undefined && quietBy < midpoint) gain.linearRampToValueAtTime(0, now + quietBy)
      gain.linearRampToValueAtTime(0, now + midpoint)
    }
    gain.linearRampToValueAtTime(target, now + end)
    if (target === 0 && !player.media.paused) {
      player.stopTimer = setTimeout(
        () => {
          player.stopTimer = undefined
          player.media.pause()
          if (
            Number.isFinite(player.media.duration) &&
            player.media.duration - player.media.currentTime < 5
          ) {
            player.media.currentTime = 0
          }
          this.releasePlayer(player)
        },
        end * 1000 + 30,
      )
    }
  }

  private releasePlayer(player: MusicPlayer): void {
    const { track, media } = player
    // Keep the two title pieces handy for style switches. Paused scene pieces
    // and the current duel piece resume from their previous musical position.
    if (
      track === 'moonlight' ||
      track === 'vesper-waltz' ||
      track === this.track ||
      track === this.activeTrack ||
      track === this.preparedTrack
    )
      return
    if (reservedScores.has(track) || [...this.duelTracks.values()].includes(track)) {
      this.trackPositions.set(track, media.currentTime)
    } else this.trackPositions.delete(track)
    this.players.delete(track)
    player.source?.disconnect()
    player.level?.disconnect()
    player.fade?.disconnect()
    for (const node of player.roomNodes ?? []) node.disconnect()
    media.removeAttribute('src')
    media.load()
  }

  private connectNightPiano(
    player: MusicPlayer,
    level: GainNode,
    fade: GainNode,
    context: AudioContext,
  ): void {
    const treble = context.createBiquadFilter()
    treble.type = 'highshelf'
    treble.frequency.value = 2350
    treble.gain.value = -2.35
    level.connect(treble).connect(fade)

    try {
      const hall = context.createConvolver()
      hall.normalize = false
      this.pianoRoom ??= this.makePianoRoom(context)
      hall.buffer = this.pianoRoom
      const wet = context.createGain()
      wet.gain.value = 0.115
      treble.connect(hall).connect(wet).connect(fade)
      player.roomNodes = [treble, hall, wet]
    } catch {
      player.roomNodes = [treble]
    }
  }

  private makePianoRoom(context: AudioContext): AudioBuffer {
    const length = Math.round(context.sampleRate * 0.93)
    const room = context.createBuffer(2, length, context.sampleRate)
    let seed = 19371
    for (let channel = 0; channel < room.numberOfChannels; channel++) {
      const samples = room.getChannelData(channel)
      let diffuse = 0
      let energy = 0
      for (let frame = 0; frame < samples.length; frame++) {
        const time = frame / context.sampleRate
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        diffuse = 0.83 * diffuse + 0.17 * (seed / 0x80000000 - 1)
        const attack = Math.min(1, Math.max(0, (time - 0.028) / 0.067))
        const end = Math.min(1, (0.93 - time) / 0.09)
        const value = diffuse * attack * Math.exp(-6.3 * time) * end
        samples[frame] = value
        energy += value * value
      }
      const scale = 1 / Math.sqrt(energy)
      for (let frame = 0; frame < samples.length; frame++) samples[frame] *= scale
      samples[Math.round(context.sampleRate * (channel ? 0.042 : 0.034))] += 0.16
      samples[Math.round(context.sampleRate * (channel ? 0.069 : 0.081))] += 0.1
    }
    return room
  }

  private createPlayer(track: SoundTrack): MusicPlayer {
    const media = new Audio()
    const player: MusicPlayer = { track, media }
    this.players.set(track, player)
    media.loop = reservedScores.has(track)
    media.preload = 'none'
    const position = this.trackPositions.get(track)
    if (position) {
      media.addEventListener(
        'loadedmetadata',
        () => {
          media.currentTime = Math.min(position, media.duration || position)
        },
        { once: true },
      )
    }
    media.addEventListener('playing', () => {
      if (track === this.track && this.musicEnabled && this.audible()) this.activate(track)
      else if (track !== this.activeTrack && player.stopTimer === undefined) {
        media.pause()
        this.releasePlayer(player)
      }
    })
    media.addEventListener('error', () => {
      if (!media.error) return
      if (media.getAttribute('src')?.endsWith('.ogg')) {
        media.src = asset(track, 'mp3')
        this.syncMusic()
      } else {
        this.unavailableTracks.add(track)
        if (track === this.track) this.nextTrack()
      }
    })
    media.addEventListener('timeupdate', () => this.checkPlaylist(track, media))
    media.addEventListener('ended', () => this.checkPlaylist(track, media))
    if (this.context) {
      try {
        const fade = this.context.createGain()
        const level = this.context.createGain()
        fade.gain.value = 0
        level.gain.value = this.musicLevel(track)
        player.source = this.context.createMediaElementSource(media)
        player.source.connect(level)
        if (playlistFor(track) === nightPlaylist) this.connectNightPiano(player, level, fade, this.context)
        else level.connect(fade)
        fade.connect(this.sceneMusic ?? this.context.destination)
        player.fade = fade
        player.level = level
      } catch {
        // Direct media playback can still work without the music gain nodes.
      }
    }
    if (!player.fade) media.volume = this.coldTheme === undefined ? this.musicLevel(track) : 0
    if (track === 'moonlight') {
      media.addEventListener('pause', () => this.strings?.pause())
      media.addEventListener('waiting', () => this.strings?.pause())
      media.addEventListener('timeupdate', () => {
        if (media.currentTime >= 2 && this.track === 'moonlight') this.prepareStrings(player)
        this.syncStrings(false)
      })
    }
    media.src = asset(track, this.format ?? 'mp3')
    return player
  }

  private checkPlaylist(track: SoundTrack, media: HTMLAudioElement): void {
    if (
      track !== this.track ||
      track !== this.activeTrack ||
      !this.musicEnabled ||
      !this.audible() ||
      this.scoreTimer !== undefined
    )
      return
    const remaining = media.duration - media.currentTime
    if (!media.ended && (!Number.isFinite(remaining) || remaining > 8)) return
    const theme = this.theme()
    const duel = this.scoreScene() === 'table'
    const next = duel ? this.peekDuelScore(theme) : this.scoreFor(theme)
    media.loop = true
    if (!next || next === track) {
      if (media.ended) this.syncMusic()
      return
    }
    if (!this.players.has(next)) {
      this.preparedTrack = next
      this.createPlayer(next).media.preload = 'auto'
    }
    if (!media.ended && remaining > 4.2) return
    this.selectScore(duel ? this.takeDuelScore(theme) : next, themeFadeSeconds)
  }

  private salonSuccessor(track: SoundTrack): SoundTrack | undefined {
    const playlist = playlistFor(track)
    const next = playlist.indexOf(track) + 1
    return [...playlist.slice(next), ...playlist.slice(0, next - 1)].find(
      (candidate) => !this.unavailableTracks.has(candidate),
    )
  }

  private peekDuelScore(theme: Theme): SoundTrack | undefined {
    let bag = this.duelBags.get(theme)?.filter((track) => !this.unavailableTracks.has(track))
    const previous = this.duelTracks.get(theme)
    if (!bag?.length) {
      bag = duelScores[theme].filter((track) => !this.unavailableTracks.has(track))
      for (let index = bag.length - 1; index > 0; index--) {
        const pick = Math.floor(Math.random() * (index + 1))
        ;[bag[index], bag[pick]] = [bag[pick], bag[index]]
      }
      if (bag.length > 1 && bag[0] === previous) [bag[0], bag[1]] = [bag[1], bag[0]]
    }
    this.duelBags.set(theme, bag)
    return bag[0] === previous ? undefined : bag[0]
  }

  private takeDuelScore(theme: Theme): SoundTrack | undefined {
    const next = this.peekDuelScore(theme)
    if (!next) return
    this.duelBags.get(theme)?.shift()
    this.duelTracks.set(theme, next)
    return next
  }

  private prepareStrings(player: MusicPlayer): void {
    if (this.strings || !player.level || !this.context) return
    const strings = new Audio()
    strings.loop = true
    const bus = this.context.createGain()
    bus.gain.value = 0
    this.context.createMediaElementSource(strings).connect(bus).connect(player.level)
    strings.addEventListener('error', () => {
      if (!strings.error || !strings.getAttribute('src')?.endsWith('.ogg')) return
      strings.src = asset('moonlight-strings', 'mp3')
    })
    strings.addEventListener('canplay', () => this.syncStrings(true))
    strings.src = asset('moonlight-strings', this.format ?? 'mp3')
    this.stringsBus = bus
    this.strings = strings
    this.updateStringsLevel()
  }

  private syncStrings(allowStart: boolean): void {
    const { strings } = this
    const music = this.players.get('moonlight')?.media
    if (!strings || !music || music.paused || music.readyState < 3 || strings.readyState < 2) return
    if (Math.abs(strings.currentTime - music.currentTime) > 0.18) {
      strings.currentTime = music.currentTime
    }
    if (allowStart && strings.paused) void strings.play().catch(() => {})
  }

  private updateStringsLevel(): void {
    if (!this.stringsBus || !this.context) return
    this.stringsBus.gain.setTargetAtTime(0.08 + this.momentum * 0.27, this.context.currentTime, 0.56)
  }

  private musicLevel(track: SoundTrack): number {
    if (track === 'moonlight') return 0.38
    if (track === 'vesper-waltz') return 0.3
    const baseline = playlistFor(track) === dayPlaylist ? 0.31 : 0.35
    return reservedScores.has(track) ? baseline : baseline * (0.72 + this.momentum * 0.28)
  }
}

export const sound = new Sound()
