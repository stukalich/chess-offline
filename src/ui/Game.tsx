import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Chessboard, defaultPieces } from 'react-chessboard'
import type { Square } from 'chess.js'
import { liveClock, useGame, type GameOptions, type GameRecord } from '../game/useGame'
import { colorName, describeResult, material, type Color } from '../game/rules'
import { HeroPattern, IconBack, IconExit, IconFlag, IconFlip, IconHandshake } from './Icons'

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

function MoveList({ sans }: { sans: string[] }) {
  const rows = []
  for (let i = 0; i < sans.length; i += 2) rows.push([sans[i], sans[i + 1]])
  return (
    <div className="moves" ref={(el) => el?.scrollTo(0, el.scrollHeight)}>
      {rows.length === 0 && <p className="muted">Ходов пока нет</p>}
      {rows.map(([w, b], i) => (
        <div key={i} className="mrow">
          <span className="mnum">{i + 1}.</span>
          <span className={`mv ${i * 2 === sans.length - 1 ? 'last' : ''}`}>{w}</span>
          <span className={`mv ${i * 2 + 1 === sans.length - 1 ? 'last' : ''}`}>{b ?? ''}</span>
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
  const [flipped, setFlipped] = useState(false)
  const [hideResult, setHideResult] = useState(false)
  const now = useNow(!!record?.clocks && !record.result)

  useEffect(() => {
    setHideResult(false)
    setSelected(null)
  }, [record?.id, record?.result])

  const history = useMemo(() => chess.history({ verbose: true }), [chess])
  const mat = useMemo(() => material(chess), [chess])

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

  const local = record.myColor === null
  const bottom: Color = local ? (flipped ? 'b' : 'w') : flipped ? (record.myColor === 'w' ? 'b' : 'w') : record.myColor!
  const top: Color = bottom === 'w' ? 'b' : 'w'
  const nameOf = (c: Color) => (c === 'w' ? record.white : record.black)
  const last = history[history.length - 1]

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

  // Подсветка: последний ход, выбранная фигура, возможные ходы, шах
  // Сплошные цвета по цвету поля, чтобы золото не смешивалось с синим в грязный оттенок
  const isLight = (sq: string) => (sq.charCodeAt(0) - 96 + Number(sq[1])) % 2 === 1
  const mark = (sq: string, strong = false): CSSProperties => ({
    backgroundColor: isLight(sq) ? (strong ? '#ffd978' : '#fde7a8') : strong ? '#f0bf3f' : '#e9c869',
  })
  const styles: Record<string, CSSProperties> = {}
  if (last) {
    styles[last.from] = mark(last.from)
    styles[last.to] = mark(last.to)
  }
  if (selected) {
    styles[selected] = mark(selected, true)
    for (const m of chess.moves({ square: selected, verbose: true })) {
      styles[m.to] = {
        ...styles[m.to],
        backgroundImage: m.captured
          ? 'radial-gradient(circle, transparent 58%, rgba(19,36,90,.28) 60%)'
          : 'radial-gradient(circle, rgba(19,36,90,.28) 22%, transparent 24%)',
      }
    }
  }
  if (chess.inCheck()) {
    const king = chess.findPiece({ type: 'k', color: turn })[0]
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
          <div className="board-wrap">
            <Chessboard
              options={{
                id: 'main',
                position: chess.fen(),
                boardOrientation: bottom === 'w' ? 'white' : 'black',
                lightSquareStyle: { backgroundColor: LIGHT },
                darkSquareStyle: { backgroundColor: DARK },
                lightSquareNotationStyle: { color: DARK, fontWeight: 700 },
                darkSquareNotationStyle: { color: LIGHT, fontWeight: 700 },
                squareStyles: styles,
                animationDurationInMs: 160,
                allowDrawingArrows: true,
                canDragPiece: ({ piece }) => g.canMove && piece.pieceType[0] === turn,
                onPieceDrop: ({ sourceSquare, targetSquare }) =>
                  !!targetSquare && g.canMove && tryMove(sourceSquare as Square, targetSquare as Square),
                onSquareClick: ({ square, piece }) => {
                  if (!g.canMove) return
                  if (selected && selected !== square && tryMove(selected, square as Square)) return
                  if (piece && piece.pieceType[0] === turn && selected !== square) setSelected(square as Square)
                  else if (!promo) setSelected(null)
                },
              }}
            />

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
                    <button className="btn soft" onClick={() => setHideResult(true)}>Посмотреть доску</button>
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
              <span className="aside">{history.length ? `${Math.ceil(history.length / 2)}-й ход` : ''}</span>
            </div>
            <MoveList sans={history.map((m) => m.san)} />
          </div>

          {actions}
        </aside>
      </div>
    </main>
  )
}
