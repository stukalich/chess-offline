import { Chess } from 'chess.js'

export type Color = 'w' | 'b'
export type TimeControl = { base: number; inc: number } | null
export type Clocks = { w: number; b: number }
export type Reason =
  | 'checkmate'
  | 'stalemate'
  | 'insufficient'
  | 'threefold'
  | 'fifty'
  | 'resign'
  | 'timeout'
  | 'agreement'
export type Result = { winner: Color | null; reason: Reason }

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
export const colorName = (c: Color) => (c === 'w' ? 'Белые' : 'Чёрные')

export function replay(moves: string[]): Chess {
  const chess = new Chess()
  for (const uci of moves) {
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  }
  return chess
}

/** Результат, который следует из самой позиции. */
export function positionResult(c: Chess): Result | null {
  if (c.isCheckmate()) return { winner: other(c.turn()), reason: 'checkmate' }
  if (c.isStalemate()) return { winner: null, reason: 'stalemate' }
  if (c.isInsufficientMaterial()) return { winner: null, reason: 'insufficient' }
  if (c.isThreefoldRepetition()) return { winner: null, reason: 'threefold' }
  if (c.isDrawByFiftyMoves()) return { winner: null, reason: 'fifty' }
  return null
}

/** Есть ли у стороны что-то кроме короля (при флажке у соперника). */
export function hasMaterial(c: Chess, color: Color) {
  return c.board().some((row) => row.some((p) => p && p.color === color && p.type !== 'k'))
}

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }
const START: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 }

/** Взятые фигуры каждой стороной и перевес в материале. */
export function material(c: Chess) {
  const count: Record<Color, Record<string, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  }
  for (const row of c.board()) for (const p of row) if (p && p.type !== 'k') count[p.color][p.type]++
  const captured = (victim: Color) =>
    (['q', 'r', 'b', 'n', 'p'] as const).flatMap((t) =>
      Array(Math.max(0, START[t] - count[victim][t])).fill(t) as string[],
    )
  const score = (col: Color) => Object.entries(count[col]).reduce((s, [t, n]) => s + VALUES[t] * n, 0)
  return {
    // что съели белые = недостающие чёрные фигуры
    capturedBy: { w: captured('b'), b: captured('w') },
    diff: score('w') - score('b'),
  }
}

export function describeResult(r: Result) {
  const score = r.winner === 'w' ? '1–0' : r.winner === 'b' ? '0–1' : '½–½'
  const reason: Record<Reason, string> = {
    checkmate: 'Мат',
    stalemate: 'Пат',
    insufficient: 'Недостаточно материала для мата',
    threefold: 'Троекратное повторение позиции',
    fifty: 'Правило 50 ходов',
    resign: r.winner ? `${colorName(other(r.winner))} сдались` : 'Сдача',
    timeout: r.winner ? `У ${r.winner === 'w' ? 'чёрных' : 'белых'} закончилось время` : 'Время вышло, но матовать нечем',
    agreement: 'Ничья по соглашению',
  }
  return { score, reason: reason[r.reason] }
}

export const TIME_CONTROLS: { label: string; tc: TimeControl }[] = [
  { label: 'Без часов', tc: null },
  { label: '3 + 2', tc: { base: 3 * 60_000, inc: 2_000 } },
  { label: '5 мин', tc: { base: 5 * 60_000, inc: 0 } },
  { label: '10 мин', tc: { base: 10 * 60_000, inc: 0 } },
  { label: '15 + 10', tc: { base: 15 * 60_000, inc: 10_000 } },
]
