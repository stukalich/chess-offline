import { useCallback, useState } from 'react'
import type { Peer } from './net/peer'
import { parseScanned } from './net/codec'
import { loadSaved, type GameOptions } from './game/useGame'
import { TIME_CONTROLS, type Color, type TimeControl } from './game/rules'
import { HostScreen, JoinScreen } from './ui/Connect'
import { GameScreen } from './ui/Game'
import { Hero, Section } from './ui/Layout'
import { IconChevron, IconPlus, IconQr, IconSpark, IconUsers, IconWifi } from './ui/Icons'

type Screen =
  | { name: 'home' }
  | { name: 'host' }
  | { name: 'join'; offer?: string }
  | { name: 'game'; opts: GameOptions }

function initialScreen(): Screen {
  // Открыли ссылку из QR-кода камерой телефона
  const s = parseScanned(location.href)
  if (s?.kind === 'o') {
    history.replaceState(null, '', location.pathname)
    return { name: 'join', offer: s.code }
  }
  return { name: 'home' }
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(initialScreen)
  const [name, setName] = useState(() => localStorage.getItem('chess.name') ?? '')
  const [tcIndex, setTcIndex] = useState(() => Number(localStorage.getItem('chess.tc') ?? 0))
  const tc: TimeControl = TIME_CONTROLS[tcIndex]?.tc ?? null
  const myName = name.trim() || 'Игрок'

  const saveName = (v: string) => {
    setName(v)
    localStorage.setItem('chess.name', v)
  }
  const pickTc = (i: number) => {
    setTcIndex(i)
    localStorage.setItem('chess.tc', String(i))
  }

  const toHome = useCallback(() => setScreen({ name: 'home' }), [])
  const exitGame = () => {
    if (screen.name === 'game' && screen.opts.mode === 'online') screen.opts.peer.close()
    toHome()
  }

  const hostConnected = useCallback(
    (peer: Peer, color: Color | 'random') =>
      setScreen({ name: 'game', opts: { mode: 'online', peer, role: 'host', myName, settings: { color, tc } } }),
    [myName, tc],
  )
  const guestConnected = useCallback(
    (peer: Peer) =>
      setScreen({
        name: 'game',
        opts: { mode: 'online', peer, role: 'guest', myName, settings: { color: 'random', tc: null } },
      }),
    [myName],
  )

  if (screen.name === 'host') return <HostScreen onConnected={hostConnected} onBack={toHome} />
  if (screen.name === 'join')
    return <JoinScreen initialOffer={screen.offer} onConnected={guestConnected} onBack={toHome} />
  if (screen.name === 'game') return <GameScreen opts={screen.opts} onExit={exitGame} onReconnect={exitGame} />

  const savedOnline = loadSaved('online')
  const savedLocal = loadSaved('local')

  return (
    <main className="page">
      <Hero
        eyebrow={<><IconWifi /> Без интернета</>}
        title="Шахматы рядом"
        subtitle="Партия вдвоём по общей Wi-Fi сети или раздаче с телефона"
      />

      <div className="content">
        <Section title="Игрок">
          <div className="card field">
            <label htmlFor="name">Ваше имя</label>
            <input id="name" value={name} placeholder="Игрок" maxLength={20} onChange={(e) => saveName(e.target.value)} />
          </div>
        </Section>

        <Section title="Контроль времени">
          <div className="pills">
            {TIME_CONTROLS.map((t, i) => (
              <button key={t.label} className={`pill ${i === tcIndex ? 'on' : ''}`} onClick={() => pickTc(i)}>
                {t.label}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Начать игру">
          <div className="actions">
            <button className="action primary" onClick={() => setScreen({ name: 'host' })}>
              <span className="action-icon"><IconPlus /></span>
              <span className="action-text">
                <b>Создать партию</b>
                <small>Покажете QR-код сопернику</small>
              </span>
              <span className="action-spark"><IconSpark /></span>
            </button>
            <button className="action" onClick={() => setScreen({ name: 'join' })}>
              <span className="action-icon"><IconQr /></span>
              <span className="action-text">
                <b>Присоединиться</b>
                <small>Отсканировать код соперника</small>
              </span>
              <IconChevron />
            </button>
            <button className="action" onClick={() => setScreen({ name: 'game', opts: { mode: 'local', tc, resume: null } })}>
              <span className="action-icon"><IconUsers /></span>
              <span className="action-text">
                <b>На одном устройстве</b>
                <small>Передавайте телефон друг другу</small>
              </span>
              <IconChevron />
            </button>
            {savedLocal && (
              <button
                className="action"
                onClick={() => setScreen({ name: 'game', opts: { mode: 'local', tc: savedLocal.tc, resume: savedLocal } })}
              >
                <span className="action-icon">♟</span>
                <span className="action-text">
                  <b>Продолжить партию</b>
                  <small>На этом устройстве, ход {savedLocal.moves.length + 1}</small>
                </span>
                <IconChevron />
              </button>
            )}
          </div>
        </Section>

        {savedOnline && (
          <div className="note">
            <b>Есть незаконченная партия</b>
            {savedOnline.white} — {savedOnline.black}. Подключитесь к тому же сопернику, и она продолжится с того же хода.
          </div>
        )}
      </div>
    </main>
  )
}
