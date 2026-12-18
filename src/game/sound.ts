// Звуки синтезируются Web Audio: никаких файлов, работает офлайн.
// Деревянный «ток» = короткий шум через полосовой фильтр + низкий тон.

export type SoundName =
  | 'move' | 'capture' | 'check' | 'castle' | 'promote'
  | 'premove' | 'tick' | 'win' | 'lose' | 'draw'

const KEY = 'chess.muted'
let ctx: AudioContext | null = null
let noiseBuf: AudioBuffer | null = null

export function isMuted() {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
export function setMuted(v: boolean) {
  try {
    localStorage.setItem(KEY, v ? '1' : '0')
  } catch {
    /* без хранилища просто не запоминаем */
  }
}

function audio() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!C) return null
    ctx = new C()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

// iOS разрешает звук только после жеста пользователя
if (typeof window !== 'undefined') {
  const unlock = () => audio()
  window.addEventListener('pointerdown', unlock, { once: true, capture: true })
  window.addEventListener('keydown', unlock, { once: true, capture: true })
}

function noise(c: AudioContext, t: number, dur: number, freq: number, gain: number) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.2, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = c.createBufferSource()
  src.buffer = noiseBuf
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = freq
  bp.Q.value = 1.2
  const g = c.createGain()
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(bp).connect(g).connect(c.destination)
  src.start(t)
  src.stop(t + dur)
}

function tone(c: AudioContext, t: number, f0: number, f1: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  o.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}

const knock = (c: AudioContext, t: number, loud = 1) => {
  noise(c, t, 0.06, 2200, 0.5 * loud)
  tone(c, t, 240, 150, 0.09, 0.35 * loud)
}

const notes = (c: AudioContext, t: number, freqs: number[], step: number, gain = 0.16) =>
  freqs.forEach((f, i) => tone(c, t + i * step, f, f, step * 2.2, gain, 'triangle'))

export function play(name: SoundName) {
  if (isMuted()) return
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01
  switch (name) {
    case 'move':
      knock(c, t)
      break
    case 'capture':
      noise(c, t, 0.09, 1400, 0.8)
      tone(c, t, 180, 90, 0.14, 0.55)
      break
    case 'castle':
      knock(c, t)
      knock(c, t + 0.09, 0.8)
      break
    case 'check':
      knock(c, t, 0.8)
      tone(c, t + 0.02, 988, 988, 0.18, 0.12, 'triangle')
      tone(c, t + 0.1, 1319, 1319, 0.22, 0.1, 'triangle')
      break
    case 'promote':
      knock(c, t)
      notes(c, t + 0.05, [659, 831, 988], 0.06, 0.12)
      break
    case 'premove':
      noise(c, t, 0.03, 3200, 0.25)
      break
    case 'tick':
      tone(c, t, 1600, 1500, 0.04, 0.08, 'square')
      break
    case 'win':
      notes(c, t, [523, 659, 784, 1047], 0.09)
      break
    case 'lose':
      notes(c, t, [494, 440, 392, 330], 0.11)
      break
    case 'draw':
      notes(c, t, [523, 587, 523], 0.1)
      break
  }
}

/** Какой звук играть для хода из chess.js (verbose) */
export function moveSound(m: { san: string; flags: string }): SoundName {
  if (m.san.includes('+')) return 'check'
  if (m.flags.includes('p')) return 'promote'
  if (m.flags.includes('k') || m.flags.includes('q')) return 'castle'
  if (m.flags.includes('c') || m.flags.includes('e')) return 'capture'
  return 'move'
}
