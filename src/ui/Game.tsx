import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Chessboard, defaultPieces } from 'react-chessboard'
import { Chess, type Square } from 'chess.js'
import { liveClock, useGame, type GameOptions, type GameRecord } from '../game/useGame'
import { colorName, describeResult, material, replay, type Color } from '../game/rules'
import { isMuted, moveSound, play, setMuted } from '../game/sound'
import {
  HeroPattern, IconBack, IconExit, IconFirst, IconFlag, IconFlip, IconHandshake,
  IconLast, IconMute, IconNext, IconPrev, IconSound,
} from './Icons'

const LIGHT = '#eef2fb'
const DARK = '#7590d6'

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [active])
  return now
}

function formatClock(ms: number) {
  if (ms < 20_000) return (ms / 1000).toFixed(1)
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Куда фигура могла бы пойти, если бы сейчас был её ход (для подсказок предхода) */
function premoveTargets(fen: string, from: Square): string[] {
  const parts = fen.split(' ')
  parts[1] = parts[1] === 'w' ? 'b' : 'w'
  parts[3] = '-'
  try {
    return new Chess(parts.join(' ')).moves({ square: from, verbose: true }).map((m) => m.to)
  } catch {
    return []
  }
}

function PlayerBar(props: {
  name: string
  color: Color
  record: GameRecord
  turn: Color
  captured: string[]
  advantage: number
  now: number
  you?: boolean
}) {
  const { record, color } = props
  const clock = liveClock(record, color, props.now)
  const active = !record.result && props.turn === color
  return (
    <div className={`player ${active ? 'active' : ''}`}>
      <div className={`avatar ${color}`}>{props.name.slice(0, 1).toUpperCase()}</div>
      <div className="pinfo">
        <div className="pname">
          {props.name}
          {props.you && <span className="you">вы</span>}
        </div>
        <div className="captured">
          {props.captured.map((t, i) => (
            <span key={i} className="cap">
              {defaultPieces[(color === 'w' ? 'b' : 'w') + t.toUpperCase()]?.()}
            </span>
          ))}
          {props.advantage > 0 && <span className="adv">+{props.advantage}</span>}
        </div>
      </div>
      {clock !== null && (
        <div className={`clock ${active ? 'running' : ''} ${clock < 20_000 ? 'low' : ''}`}>
          {formatClock(clock)}
        </div>
      )}
    </div>
  )
}

function MoveList({ sans, current, onPick }: { sans: string[]; current: number; onPick: (ply: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector('.mv.cur')?.scrollIntoView({ block: 'nearest' })
  }, [current, sans.length])
  const rows = []
  for (let i = 0; i < sans.length; i += 2) rows.push([sans[i], sans[i + 1]])
  return (
    <div className="moves" ref={box}>
      {rows.length === 0 && <p className="muted">Ходов пока нет</p>}
      {rows.map(([w, b], i) => (
        <div key={i} className="mrow">
          <span className="mnum">{i + 1}.</span>
          <button className={`mv ${i * 2 === current ? 'cur' : ''}`} onClick={() => onPick(i * 2 + 1)}>
            {w}
          </button>
          {b !== undefined ? (
            <button className={`mv ${i * 2 + 1 === current ? 'cur' : ''}`} onClick={() => onPick(i * 2 + 2)}>
              {b}
            </button>
          ) : (
            <span />
          )}
        </div>
      ))}
    </div>
  )
}

export function GameScreen(props: { opts: GameOptions; onExit: () => void; onReconnect: () => void }) {
  const g = useGame(props.opts)
  const { record, chess, turn } = g
  const [selected, setSelected] = useState<Square | null>(null)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [premove, setPremove] = useState<{ from: Square; to: Square } | null>(null)
  const [flipped, setFlipped] = useState(false)
  const [hideResult, setHideResult] = useState(false)
  const [muted, setMutedState] = useState(isMuted)
  /** null — живая позиция; число — сколько полуходов показываем при просмотре */
  const [viewPly, setViewPly] = useState<number | null>(null)
  const now = useNow(!!record?.clocks && !record.result)

  const history = useMemo(() => chess.history({ verbose: true }), [chess])
  const total = history.length
  const viewing = viewPly !== null && viewPly < total
  const shownPly = viewing ? viewPly : total
  const shown = useMemo(
    () => (viewing ? replay((record?.moves ?? []).slice(0, shownPly)) : chess),
    [viewing, shownPly, record?.moves, chess],
  )
  const mat = useMemo(() => material(shown), [shown])

  useEffect(() => {
    setHideResult(false)
    setSelected(null)
    setPremove(null)
  }, [record?.id, record?.result])

  // Новый ход: возвращаемся к живой позиции и играем звук
  const prevTotal = useRef<number | null>(null)
  useEffect(() => {
    setViewPly(null)
    if (prevTotal.current !== null && total === prevTotal.current + 1) play(moveSound(history[total - 1]))
    prevTotal.current = total
  }, [total, history])

  // Звук конца партии
  const prevResult = useRef(record?.result ?? null)
  useEffect(() => {
    const r = record?.result ?? null
    if (r && !prevResult.current) {
      const mine = record?.myColor
      play(r.winner === null ? 'draw' : !mine || r.winner === mine ? 'win' : 'lose')
    }
    prevResult.current = r
  }, [record?.result, record?.myColor])

  // Тиканье, когда у меня меньше 10 секунд
  const watched: Color | null = record ? (record.myColor ?? turn) : null
  const myMs = record && watched && turn === watched ? liveClock(record, watched, now) : null
  const tickSec = myMs !== null && myMs > 0 && myMs <= 10_000 && record?.moves.length ? Math.ceil(myMs / 1000) : 0
  useEffect(() => {
    if (tickSec) play('tick')
  }, [tickSec])

  const goTo = useCallback(
    (ply: number) => {
      const p = Math.max(0, Math.min(total, ply))
      if (p > shownPly && p === shownPly + 1) play(moveSound(history[p - 1]))
      else if (p !== shownPly) play('premove')
      setViewPly(p >= total ? null : p)
      setSelected(null)
    },
    [total, shownPly, history],
  )

  // Стрелки клавиатуры на компьютере
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowLeft') goTo(shownPly - 1)
      else if (e.key === 'ArrowRight') goTo(shownPly + 1)
      else if (e.key === 'ArrowUp' || e.key === 'Home') goTo(0)
      else if (e.key === 'ArrowDown' || e.key === 'End') goTo(total)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goTo, shownPly, total])

  const local = record?.myColor === null
  const canPremove =
    !!record && !local && !record.result && g.link !== 'closed' && turn !== record.myColor && !viewing

  // Как только наступил наш ход — выполняем предход (или тихо отменяем, если он стал невозможен)
  useEffect(() => {
    if (!premove || !g.canMove || viewing) return
    const legal = chess.moves({ square: premove.from, verbose: true }).filter((m) => m.to === premove.to)
    setPremove(null)
    if (legal.length) g.move(premove.from, premove.to, legal.some((m) => m.promotion) ? 'q' : undefined)
  }, [premove, g, chess, viewing])

  if (!record) {
    return (
      <main className="page">
        <div className="content center">
          <p className="wait">Договариваемся с соперником о партии…</p>
          <button className="btn soft" onClick={props.onExit}>Выйти</button>
        </div>
      </main>
    )
  }

  const myPieceColor: Color = local ? turn : record.myColor!
  const bottom: Color = local ? (flipped ? 'b' : 'w') : flipped ? (record.myColor === 'w' ? 'b' : 'w') : record.myColor!
  const top: Color = bottom === 'w' ? 'b' : 'w'
  const nameOf = (c: Color) => (c === 'w' ? record.white : record.black)
  const last = shownPly > 0 ? history[shownPly - 1] : undefined

  const tryMove = (from: Square, to: Square) => {
    const legal = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to)
    if (legal.length === 0) return false
    if (legal.some((m) => m.promotion)) {
      setPromo({ from, to })
      return false
    }
    setSelected(null)
    return g.move(from, to)
  }

  const setPre = (from: Square, to: Square) => {
    setPremove({ from, to })
    setSelected(null)
    play('premove')
  }

  // Подсветка: сплошные цвета по цвету поля, чтобы золото не смешивалось с синим в грязный оттенок
  const isLight = (sq: string) => (sq.charCodeAt(0) - 96 + Number(sq[1])) % 2 === 1
  const mark = (sq: string, strong = false): CSSProperties => ({
    backgroundColor: isLight(sq) ? (strong ? '#ffd978' : '#fde7a8') : strong ? '#f0bf3f' : '#e9c869',
  })
  const preMark = (sq: string): CSSProperties => ({ backgroundColor: isLight(sq) ? '#a9bcf5' : '#3f5cc0' })
  const dot = (capture: boolean) =>
    capture
      ? 'radial-gradient(circle, transparent 58%, rgba(19,36,90,.28) 60%)'
      : 'radial-gradient(circle, rgba(19,36,90,.28) 22%, transparent 24%)'

  const styles: Record<string, CSSProperties> = {}
  if (last) {
    styles[last.from] = mark(last.from)
    styles[last.to] = mark(last.to)
  }
  if (premove && !viewing) {
    styles[premove.from] = preMark(premove.from)
    styles[premove.to] = preMark(premove.to)
  }
  if (selected && !viewing) {
    styles[selected] = mark(selected, true)
    const targets = g.canMove
      ? chess.moves({ square: selected, verbose: true }).map((m) => ({ to: m.to, cap: !!m.captured }))
      : premoveTargets(chess.fen(), selected).map((to) => ({ to, cap: !!chess.get(to as Square) }))
    for (const t of targets) styles[t.to] = { ...styles[t.to], backgroundImage: dot(t.cap) }
  }
  if (shown.inCheck()) {
    const king = shown.findPiece({ type: 'k', color: shown.turn() })[0]
    if (king) {
      styles[king] = {
        ...styles[king],
        background: 'radial-gradient(circle, #ff2a2a 0%, rgba(231,0,0,.7) 35%, rgba(169,0,0,0) 75%)',
      }
    }
  }

  const res = record.result ? describeResult(record.result) : null
  const resultTitle = !record.result
    ? ''
    : record.result.winner === null
      ? 'Ничья'
      : local
        ? `${colorName(record.result.winner)} победили`
        : record.result.winner === record.myColor
          ? 'Вы победили!'
          : 'Вы проиграли'

  let status: { text: string; tone: string }
  if (res) status = { text: resultTitle, tone: 'over' }
  else if (chess.inCheck()) status = { text: `Шах! Ход ${turn === 'w' ? 'белых' : 'чёрных'}`, tone: 'check' }
  else if (local) status = { text: `Ход ${turn === 'w' ? 'белых' : 'чёрных'}`, tone: '' }
  else if (premove) status = { text: 'Предход готов', tone: 'pre' }
  else status = turn === record.myColor ? { text: 'Ваш ход', tone: 'mine' } : { text: 'Ход соперника', tone: '' }

  const bar = (c: Color) => (
    <PlayerBar
      name={nameOf(c)}
      color={c}
      record={record}
      turn={turn}
      captured={mat.capturedBy[c]}
      advantage={c === 'w' ? mat.diff : -mat.diff}
      now={now}
      you={!local && record.myColor === c}
    />
  )

  const canInteract = !viewing && (g.canMove || canPremove)

  const actions = (
    <nav className="dock" aria-label="Действия в партии">
      {!record.result ? (
        <>
          <button className="dock-btn" disabled={g.drawOffer === 'sent' || g.link === 'closed'} onClick={g.offerDraw}>
            <IconHandshake />
            <span>{g.drawOffer === 'sent' ? 'Предложена' : 'Ничья'}</span>
          </button>
          <button className="dock-btn" onClick={() => confirm('Сдаться?') && g.resign()}>
            <IconFlag />
            <span>Сдаться</span>
          </button>
        </>
      ) : (
        <button className="dock-btn active" onClick={() => setHideResult(false)}>
          <IconFlag />
          <span>Итог</span>
        </button>
      )}
      <button className="dock-btn" onClick={() => setFlipped((f) => !f)}>
        <IconFlip />
        <span>Перевернуть</span>
      </button>
      <button className="dock-btn" onClick={props.onExit}>
        <IconExit />
        <span>Выйти</span>
      </button>
    </nav>
  )

  return (
    <main className="page game-page">
      <header className="game-head">
        <HeroPattern />
        <div className="game-head-inner">
          <button className="round-btn" onClick={props.onExit} aria-label="Выйти в меню">
            <IconBack />
          </button>
          <div className={`status ${status.tone}`}>{status.text}</div>
          {!local ? (
            <div className={`link ${g.link}`} title="Соединение с соперником">
              <span className="dot" />
              <span className="link-text">
                {g.link === 'open' && 'На связи'}
                {g.link === 'unstable' && 'Связь слабая'}
                {g.link === 'connecting' && 'Подключение'}
                {g.link === 'closed' && 'Нет связи'}
              </span>
            </div>
          ) : (
            <span className="link-spacer" />
          )}
        </div>
      </header>

      <div className="game">
        <div className="board-col">
          {bar(top)}
          <div className={`board-wrap ${viewing ? 'viewing' : ''}`}>
            <Chessboard
              options={{
                id: 'main',
                position: shown.fen(),
                boardOrientation: bottom === 'w' ? 'white' : 'black',
                lightSquareStyle: { backgroundColor: LIGHT },
                darkSquareStyle: { backgroundColor: DARK },
                lightSquareNotationStyle: { color: DARK, fontWeight: 700 },
                darkSquareNotationStyle: { color: LIGHT, fontWeight: 700 },
                squareStyles: styles,
                animationDurationInMs: 160,
                allowDrawingArrows: true,
                canDragPiece: ({ piece }) => canInteract && piece.pieceType[0] === myPieceColor,
                onPieceDrop: ({ sourceSquare, targetSquare }) => {
                  if (!targetSquare || sourceSquare === targetSquare || viewing) return false
                  if (g.canMove) return tryMove(sourceSquare as Square, targetSquare as Square)
                  if (canPremove) setPre(sourceSquare as Square, targetSquare as Square)
                  return false
                },
                onSquareClick: ({ square, piece }) => {
                  const sq = square as Square
                  if (viewing) return goTo(total) // нажатие на доску при просмотре — назад к игре
                  const own = !!piece && piece.pieceType[0] === myPieceColor
                  if (g.canMove) {
                    if (selected && selected !== sq && tryMove(selected, sq)) return
                    if (own && selected !== sq) setSelected(sq)
                    else if (!promo) setSelected(null)
                    return
                  }
                  if (!canPremove) return
                  if (selected && selected !== sq && !own) return setPre(selected, sq)
                  if (own && selected !== sq) {
                    setSelected(sq)
                    setPremove(null)
                  } else {
                    setSelected(null)
                    setPremove(null)
                  }
                },
              }}
            />

            {viewing && (
              <button className="view-chip" onClick={() => goTo(total)}>
                {shownPly === 0
                  ? 'Начальная позиция'
                  : `После ${Math.ceil(shownPly / 2)}${shownPly % 2 ? '.' : '…'} ${history[shownPly - 1].san}`}{' '}
                · к игре
              </button>
            )}

            {promo && (
              <div className="overlay" onClick={() => setPromo(null)}>
                <div className="sheet promo" onClick={(e) => e.stopPropagation()}>
                  <p>Превратить пешку в</p>
                  <div className="promo-row">
                    {(['q', 'r', 'b', 'n'] as const).map((p) => (
                      <button
                        key={p}
                        onClick={() => {
                          g.move(promo.from, promo.to, p)
                          setPromo(null)
                          setSelected(null)
                        }}
                      >
                        {defaultPieces[turn + p.toUpperCase()]?.()}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {res && !hideResult && (
              <div className="overlay">
                <div className="sheet result">
                  <div className={`result-badge ${record.result!.winner === null ? 'draw' : ''}`}>
                    {record.result!.winner === null ? '½' : record.result!.reason === 'checkmate' ? '♚' : '🏁'}
                  </div>
                  <h3>{resultTitle}</h3>
                  <p className="reason">{res.reason}</p>
                  <p className="score">{res.score}</p>
                  <div className="result-actions">
                    {g.rematch === 'received' ? (
                      <>
                        <p className="muted">Соперник предлагает реванш</p>
                        <button className="btn primary" onClick={() => g.answerRematch(true)}>Принять реванш</button>
                        <button className="btn ghost" onClick={() => g.answerRematch(false)}>Отказаться</button>
                      </>
                    ) : (
                      <button className="btn primary" disabled={g.rematch === 'sent' || g.link === 'closed'} onClick={g.offerRematch}>
                        {g.rematch === 'sent' ? 'Ждём ответа…' : local ? 'Новая партия' : 'Реванш'}
                      </button>
                    )}
                    <button className="btn soft" onClick={() => { setHideResult(true); goTo(0) }}>
                      Разобрать партию
                    </button>
                    <button className="btn ghost" onClick={() => setHideResult(true)}>Посмотреть доску</button>
                  </div>
                </div>
              </div>
            )}
          </div>
          {bar(bottom)}
        </div>

        <aside className="side">
          {g.link === 'closed' && !local && (
            <div className="banner danger">
              <b>Соединение потеряно</b>
              <span>Партия сохранена. Подключитесь заново — она продолжится с этого хода.</span>
              <button className="btn primary small" onClick={props.onReconnect}>Переподключиться</button>
            </div>
          )}

          {g.drawOffer === 'received' && !record.result && (
            <div className="banner">
              <b>Соперник предлагает ничью</b>
              <div className="row">
                <button className="btn primary small" onClick={() => g.answerDraw(true)}>Согласиться</button>
                <button className="btn soft small" onClick={() => g.answerDraw(false)}>Отказаться</button>
              </div>
            </div>
          )}

          <div className="card moves-card">
            <div className="card-head">
              <h2>Ходы</h2>
              <button
                className="icon-btn"
                aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                onClick={() => {
                  setMuted(!muted)
                  setMutedState(!muted)
                  if (muted) play('move')
                }}
              >
                {muted ? <IconMute /> : <IconSound />}
              </button>
            </div>
            <MoveList sans={history.map((m) => m.san)} current={shownPly - 1} onPick={goTo} />
            <div className="nav-row">
              <button className="nav-btn" disabled={shownPly === 0} onClick={() => goTo(0)} aria-label="В начало">
                <IconFirst />
              </button>
              <button className="nav-btn" disabled={shownPly === 0} onClick={() => goTo(shownPly - 1)} aria-label="Ход назад">
                <IconPrev />
              </button>
              <button className="nav-btn" disabled={!viewing} onClick={() => goTo(shownPly + 1)} aria-label="Ход вперёд">
                <IconNext />
              </button>
              <button className={`nav-btn ${viewing ? 'live' : ''}`} disabled={!viewing} onClick={() => goTo(total)} aria-label="К текущей позиции">
                <IconLast />
              </button>
            </div>
          </div>

          {actions}
        </aside>
      </div>
    </main>
  )
}
