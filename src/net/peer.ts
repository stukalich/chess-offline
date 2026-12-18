import { pack, unpack } from './codec'

export type LinkState = 'connecting' | 'open' | 'unstable' | 'closed'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Msg = { type: string; [k: string]: any }

// Прямое соединение двух браузеров без серверов: STUN/TURN не нужны,
// т.к. устройства в одной локальной сети.
export class Peer {
  readonly pc: RTCPeerConnection
  readonly dc: RTCDataChannel
  state: LinkState = 'connecting'
  private msgListeners = new Set<(m: Msg) => void>()
  private stateListeners = new Set<(s: LinkState) => void>()
  private queue: Msg[] = []

  constructor() {
    this.pc = new RTCPeerConnection({ iceServers: [] })
    // negotiated: обе стороны создают канал сами — меньше рукопожатий
    this.dc = this.pc.createDataChannel('chess', { negotiated: true, id: 0, ordered: true })
    this.dc.onopen = () => this.setState('open')
    this.dc.onclose = () => this.setState('closed')
    this.dc.onmessage = (e) => {
      let m: Msg
      try {
        m = JSON.parse(e.data)
      } catch {
        return
      }
      // Сообщения до подписки (переход между экранами) не теряем
      if (this.msgListeners.size === 0) this.queue.push(m)
      else this.msgListeners.forEach((l) => l(m))
    }
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState
      if (s === 'failed' || s === 'closed') this.setState('closed')
      else if (s === 'disconnected') this.setState('unstable')
      else if (s === 'connected' && this.dc.readyState === 'open') this.setState('open')
    }
  }

  private setState(s: LinkState) {
    if (this.state === 'closed' || this.state === s) return
    this.state = s
    this.stateListeners.forEach((l) => l(s))
  }

  onMessage(fn: (m: Msg) => void) {
    this.msgListeners.add(fn)
    const q = this.queue
    this.queue = []
    q.forEach(fn)
    return () => {
      this.msgListeners.delete(fn)
    }
  }

  onState(fn: (s: LinkState) => void) {
    this.stateListeners.add(fn)
    return () => {
      this.stateListeners.delete(fn)
    }
  }

  send(m: Msg) {
    if (this.dc.readyState === 'open') this.dc.send(JSON.stringify(m))
  }

  close() {
    this.setState('closed')
    this.dc.close()
    this.pc.close()
  }
}

function gatherCandidates(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 3000)
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer)
        resolve()
      }
    })
  })
}

/** Создатель партии: готовит приглашение. */
export async function createOffer() {
  const peer = new Peer()
  await peer.pc.setLocalDescription(await peer.pc.createOffer())
  await gatherCandidates(peer.pc)
  return { peer, code: pack('o', peer.pc.localDescription!.sdp) }
}

/** Создатель партии: принимает ответ соперника. */
export async function acceptAnswer(peer: Peer, code: string) {
  const { kind, sdp } = unpack(code)
  if (kind !== 'a') throw new Error('Это не ответный код')
  await peer.pc.setRemoteDescription({ type: 'answer', sdp })
}

/** Присоединяющийся: по приглашению готовит ответ. */
export async function createAnswer(offerCode: string) {
  const { kind, sdp } = unpack(offerCode)
  if (kind !== 'o') throw new Error('Это не код приглашения')
  const peer = new Peer()
  await peer.pc.setRemoteDescription({ type: 'offer', sdp })
  await peer.pc.setLocalDescription(await peer.pc.createAnswer())
  await gatherCandidates(peer.pc)
  return { peer, code: pack('a', peer.pc.localDescription!.sdp) }
}
