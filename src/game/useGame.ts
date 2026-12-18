import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LinkState, Msg, Peer } from '../net/peer'
import {
  hasMaterial,
  other,
  positionResult,
  replay,
  type Clocks,
  type Color,
  type Result,
  type TimeControl,
} from './rules'

export interface GameRecord {
  id: string
  white: string
  black: string
  /** Чьими фигурами играю я; null — оба игрока за одним устройством */
  myColor: Color | null
  tc: TimeControl
  /** Остаток времени на момент начала текущего хода */
  clocks: Clocks | null
  turnStartedAt: number
  moves: string[] // UCI
  result: Result | null
}

export interface HostSettings {
  color: Color | 'random'
  tc: TimeControl
}

export type Offer = 'none' | 'sent' | 'received'

export type GameOptions =
  | { mode: 'local'; tc: TimeControl; resume?: GameRecord | null }
  | { mode: 'online'; peer: Peer; role: 'host' | 'guest'; myName: string; settings: HostSettings }

const STORAGE = { online: 'chess.online.v1', local: 'chess.local.v1' }

export function loadSaved(mode: 'online' | 'local'): GameRecord | null {
  try {
    const r = JSON.parse(localStorage.getItem(STORAGE[mode]) ?? 'null') as GameRecord | null
    return r && !r.result ? { ...r, turnStartedAt: Date.now() } : null
  } catch {
    return null
  }
}

const newId = () => Math.random().toString(36).slice(2, 10)
const freshClocks = (tc: TimeControl): Clocks | null => (tc ? { w: tc.base, b: tc.base } : null)

/** Сколько времени осталось у стороны прямо сейчас. */
export function liveClock(rec: GameRecord, color: Color, now: number) {
  if (!rec.clocks) return null
  const base = rec.clocks[color]
  const running = !rec.result && rec.moves.length >= 1 && replayTurn(rec) === color
  return running ? Math.max(0, base - (now - rec.turnStartedAt)) : base
}
const replayTurn = (rec: GameRecord): Color => (rec.moves.length % 2 === 0 ? 'w' : 'b')

/** Публичная часть записи, которую хост отправляет гостю. */
const wire = (r: GameRecord) => ({
  id: r.id, white: r.white, black: r.black, tc: r.tc, clocks: r.clocks, moves: r.moves, result: r.result,
})

export function useGame(opts: GameOptions) {
  const online = opts.mode === 'online' ? opts : null
  const peer = online?.peer ?? null
  const storageKey = STORAGE[opts.mode]

  const initial = (): GameRecord | null => {
    if (opts.mode === 'online') return null // ждём согласования с соперником
    return (
      opts.resume ?? {
        id: newId(), white: 'Белые', black: 'Чёрные', myColor: null, tc: opts.tc,
        clocks: freshClocks(opts.tc), turnStartedAt: Date.now(), moves: [], result: null,
      }
    )
  }

  const [record, setRecord] = useState<GameRecord | null>(initial)
  const recordRef = useRef(record)
  const [oppName, setOppName] = useState<string | null>(null)
  const [drawOffer, setDrawOffer] = useState<Offer>('none')
  const [rematch, setRematch] = useState<Offer>('none')
  const [link, setLink] = useState<LinkState>(peer?.state ?? 'open')

  const commit = useCallback(
    (r: GameRecord) => {
      recordRef.current = r
      setRecord(r)
      localStorage.setItem(storageKey, JSON.stringify(r))
    },
    [storageKey],
  )
  const send = useCallback((m: Msg) => peer?.send(m), [peer])

  const sendSetup = useCallback(
    (r: GameRecord) => send({ type: 'setup', game: wire(r), yourColor: other(r.myColor!) }),
    [send],
  )

  const startRematch = useCallback(() => {
    const prev = recordRef.current
    if (!prev) return
    const r: GameRecord = {
      id: newId(),
      // онлайн игроки меняются цветами; на одном устройстве названия сторон те же
      white: prev.myColor ? prev.black : prev.white,
      black: prev.myColor ? prev.white : prev.black,
      myColor: prev.myColor ? other(prev.myColor) : null,
      tc: prev.tc, clocks: freshClocks(prev.tc), turnStartedAt: Date.now(), moves: [], result: null,
    }
    commit(r)
    setDrawOffer('none')
    setRematch('none')
    if (online) sendSetup(r)
  }, [commit, online, sendSetup])

  const finish = useCallback(
    (result: Result, extra?: Partial<GameRecord>) => {
      const r = recordRef.current
      if (!r || r.result) return
      commit({ ...r, ...extra, result })
      setDrawOffer('none')
      send({ type: 'result', result, clocks: extra?.clocks ?? r.clocks })
    },
    [commit, send],
  )

  // --- Сетевой протокол ---
  const settingsRef = useRef(online?.settings)
  const pendingRef = useRef<GameRecord | null>(null)

  useEffect(() => {
    if (!peer || !online) return
    const { role, myName } = online

    const requestSync = () => {
      if (role === 'guest') send({ type: 'syncReq' })
      else if (recordRef.current) sendSetup(recordRef.current)
    }

    const onHelloAsHost = (m: Msg) => {
      setOppName(m.name)
      const mine = loadSaved('online')
      const theirs = m.saved as GameRecord | null
      let r: GameRecord
      if (mine && mine.myColor && theirs && theirs.id === mine.id) {
        // Продолжаем прерванную партию — берём ту версию, где больше ходов
        r = theirs.moves.length > mine.moves.length
          ? { ...mine, moves: theirs.moves, clocks: theirs.clocks }
          : mine
        r = { ...r, turnStartedAt: Date.now() }
      } else if (recordRef.current) {
        r = recordRef.current
      } else {
        pendingRef.current ??= (() => {
          const s = settingsRef.current!
          const color: Color = s.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : s.color
          return {
            id: newId(),
            white: color === 'w' ? myName : m.name,
            black: color === 'w' ? m.name : myName,
            myColor: color, tc: s.tc, clocks: freshClocks(s.tc),
            turnStartedAt: Date.now(), moves: [], result: null,
          }
        })()
        r = pendingRef.current
      }
      commit(r)
      sendSetup(r)
    }

    const onMove = (m: Msg) => {
      const r = recordRef.current
      if (!r || r.result) return
      if (m.ply !== r.moves.length + 1) return requestSync()
      const chess = replay(r.moves)
      try {
        chess.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] })
      } catch {
        return requestSync()
      }
      commit({
        ...r, moves: [...r.moves, m.uci], clocks: m.clocks ?? r.clocks,
        turnStartedAt: Date.now(), result: positionResult(chess),
      })
      setDrawOffer((d) => (d === 'sent' ? 'none' : d)) // ход соперника = отказ от ничьей
    }

    const handle = (m: Msg) => {
      switch (m.type) {
        case 'hello':
          if (role === 'host') onHelloAsHost(m)
          else setOppName(m.name)
          break
        case 'setup':
          if (role !== 'guest') break
          commit({ ...m.game, myColor: m.yourColor, turnStartedAt: Date.now() })
          setDrawOffer('none')
          setRematch('none')
          break
        case 'syncReq':
          if (role === 'host' && recordRef.current) sendSetup(recordRef.current)
          break
        case 'move':
          onMove(m)
          break
        case 'result': {
          const r = recordRef.current
          if (r && !r.result) commit({ ...r, result: m.result, clocks: m.clocks ?? r.clocks })
          setDrawOffer('none')
          break
        }
        case 'draw':
          if (m.action === 'offer') setDrawOffer('received')
          else setDrawOffer('none')
          if (m.action === 'accept') {
            const r = recordRef.current
            if (r && !r.result) commit({ ...r, result: { winner: null, reason: 'agreement' } })
          }
          break
        case 'rematch':
          if (m.action === 'offer') setRematch('received')
          else if (m.action === 'decline') setRematch('none')
          else if (m.action === 'accept' && role === 'host') startRematch()
          break
      }
    }

    const offMsg = peer.onMessage(handle)
    const offState = peer.onState(setLink)
    setLink(peer.state)
    send({ type: 'hello', name: myName, saved: role === 'guest' ? loadSaved('online') : null })
    return () => {
      offMsg()
      offState()
    }
  }, [peer, online, send, sendSetup, commit, startRematch])

  // --- Действия игрока ---
  const chess = useMemo(() => replay(record?.moves ?? []), [record?.moves])
  const turn = chess.turn()
  const canMove = !!record && !record.result && (record.myColor === null || record.myColor === turn) && link !== 'closed'

  const move = useCallback(
    (from: string, to: string, promotion?: string) => {
      const r = recordRef.current
      if (!r || r.result) return false
      const c = replay(r.moves)
      const side = c.turn()
      if (r.myColor && r.myColor !== side) return false
      let mv
      try {
        mv = c.move({ from, to, promotion })
      } catch {
        return false
      }
      const now = Date.now()
      let clocks = r.clocks
      if (clocks && r.tc) {
        const spent = r.moves.length >= 1 ? now - r.turnStartedAt : 0
        clocks = { ...clocks, [side]: Math.max(0, clocks[side] - spent) + r.tc.inc }
      }
      const uci = from + to + (mv.promotion ?? '')
      const next: GameRecord = {
        ...r, moves: [...r.moves, uci], clocks, turnStartedAt: now, result: positionResult(c),
      }
      commit(next)
      send({ type: 'move', uci, ply: next.moves.length, clocks })
      if (drawOffer === 'received') {
        send({ type: 'draw', action: 'decline' })
      }
      setDrawOffer('none')
      return true
    },
    [commit, send, drawOffer],
  )

  // Флажок: проверяем время стороны, которая сейчас ходит
  useEffect(() => {
    if (!record?.clocks || record.result || record.moves.length < 1) return
    const id = setInterval(() => {
      const r = recordRef.current
      if (!r?.clocks || r.result) return
      const side = replayTurn(r)
      if ((liveClock(r, side, Date.now()) ?? 1) > 0) return
      const c = replay(r.moves)
      const winner = hasMaterial(c, other(side)) ? other(side) : null
      finish({ winner, reason: 'timeout' }, { clocks: { ...r.clocks, [side]: 0 } })
    }, 200)
    return () => clearInterval(id)
  }, [record?.clocks, record?.result, record?.moves.length, finish])

  const resign = useCallback(() => {
    const r = recordRef.current
    if (!r || r.result) return
    const loser = r.myColor ?? replay(r.moves).turn()
    finish({ winner: other(loser), reason: 'resign' })
  }, [finish])

  const offerDraw = useCallback(() => {
    if (!online) return finish({ winner: null, reason: 'agreement' })
    setDrawOffer('sent')
    send({ type: 'draw', action: 'offer' })
  }, [online, finish, send])

  const answerDraw = useCallback(
    (accept: boolean) => {
      send({ type: 'draw', action: accept ? 'accept' : 'decline' })
      setDrawOffer('none')
      const r = recordRef.current
      if (accept && r && !r.result) commit({ ...r, result: { winner: null, reason: 'agreement' } })
    },
    [send, commit],
  )

  const offerRematch = useCallback(() => {
    if (!online) return startRematch()
    setRematch('sent')
    send({ type: 'rematch', action: 'offer' })
  }, [online, startRematch, send])

  const answerRematch = useCallback(
    (accept: boolean) => {
      send({ type: 'rematch', action: accept ? 'accept' : 'decline' })
      setRematch('none')
      if (accept && online?.role === 'host') startRematch()
    },
    [send, online, startRematch],
  )

  return {
    record, chess, turn, canMove, link, oppName, drawOffer, rematch,
    move, resign, offerDraw, answerDraw, offerRematch, answerRematch,
  }
}
