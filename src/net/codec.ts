// Сжатие WebRTC SDP до короткой строки для QR-кода и обратно.
// В SDP канала данных значимы только ICE-логин/пароль, отпечаток DTLS,
// роль DTLS, mid и кандидаты — остальное восстанавливаем по шаблону.

export type SignalKind = 'o' | 'a' // offer | answer

interface Packed {
  v: 1
  k: SignalKind
  u: string // ice-ufrag
  p: string // ice-pwd
  h: string // алгоритм отпечатка
  f: string // отпечаток в base64
  s: string // setup
  m: string // mid
  c: string[] // кандидаты
}

const b64url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromB64url = (s: string) => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/')
  return atob(b + '='.repeat((4 - (b.length % 4)) % 4))
}

const fpToB64 = (fp: string) =>
  btoa(String.fromCharCode(...fp.split(':').map((h) => parseInt(h, 16))))
const b64ToFp = (b: string) =>
  Array.from(atob(b), (ch) => ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join(':')

export function pack(kind: SignalKind, sdp: string): string {
  const lines = sdp.split(/\r?\n/)
  const get = (prefix: string) => {
    const line = lines.find((l) => l.startsWith(prefix))
    if (!line) throw new Error(`В SDP нет ${prefix}`)
    return line.slice(prefix.length).trim()
  }
  const [alg, fp] = get('a=fingerprint:').split(' ')
  const candidates = lines
    .filter((l) => l.startsWith('a=candidate:'))
    .map((l) => l.slice('a=candidate:'.length).trim().split(' '))
    .filter((t) => t[2]?.toLowerCase() === 'udp')
    .map((t) => t.slice(0, 8).join(' '))
  if (candidates.length === 0) {
    throw new Error('Нет сетевых адресов. Подключитесь к Wi-Fi или к раздаче с телефона.')
  }
  const packed: Packed = {
    v: 1,
    k: kind,
    u: get('a=ice-ufrag:'),
    p: get('a=ice-pwd:'),
    h: alg,
    f: fpToB64(fp),
    s: get('a=setup:'),
    m: get('a=mid:'),
    c: candidates,
  }
  return b64url(JSON.stringify(packed))
}

export function unpack(code: string): { kind: SignalKind; sdp: string } {
  let p: Packed
  try {
    p = JSON.parse(fromB64url(code.trim()))
  } catch {
    throw new Error('Не удалось прочитать код')
  }
  if (p.v !== 1 || (p.k !== 'o' && p.k !== 'a')) throw new Error('Неизвестный формат кода')
  const sdp = [
    'v=0',
    `o=- ${Math.floor(Math.random() * 1e15)} 2 IN IP4 127.0.0.1`,
    's=-',
    't=0 0',
    `a=group:BUNDLE ${p.m}`,
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...p.c.map((c) => `a=candidate:${c}`),
    'a=end-of-candidates',
    `a=ice-ufrag:${p.u}`,
    `a=ice-pwd:${p.p}`,
    `a=fingerprint:${p.h} ${b64ToFp(p.f)}`,
    `a=setup:${p.s}`,
    `a=mid:${p.m}`,
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n')
  return { kind: p.k, sdp }
}

// Текст, который кладём в QR. Приглашение — ссылка, чтобы его можно было
// открыть обычной камерой iPhone. Ответ — просто строка с префиксом.
const ANSWER_PREFIX = 'CHESS-A:'

export const offerUrl = (code: string) =>
  `${location.origin}${location.pathname}#o=${code}`
export const answerText = (code: string) => ANSWER_PREFIX + code

export function parseScanned(text: string): { kind: SignalKind; code: string } | null {
  const t = text.trim()
  const i = t.indexOf('#o=')
  if (i >= 0) return { kind: 'o', code: t.slice(i + 3) }
  if (t.startsWith(ANSWER_PREFIX)) return { kind: 'a', code: t.slice(ANSWER_PREFIX.length) }
  return null
}
