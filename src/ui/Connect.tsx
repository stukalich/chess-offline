import { useCallback, useEffect, useRef, useState } from 'react'
import { answerText, offerUrl, parseScanned } from '../net/codec'
import { acceptAnswer, createAnswer, createOffer, type Peer } from '../net/peer'
import type { Color } from '../game/rules'
import { QrCode, QrScan } from './Qr'
import { Hero, Section } from './Layout'
import { IconCamera, IconQr } from './Icons'

/** Держим соединение, пока экран открыт; закрываем, если ушли не подключившись. */
function usePeerLifecycle(onOpen: (p: Peer) => void) {
  const peerRef = useRef<Peer | null>(null)
  const handedOver = useRef(false)
  const attach = useCallback(
    (p: Peer) => {
      peerRef.current = p
      p.onState((s) => {
        if (s === 'open' && !handedOver.current) {
          handedOver.current = true
          onOpen(p)
        }
      })
    },
    [onOpen],
  )
  useEffect(
    () => () => {
      if (!handedOver.current) peerRef.current?.close()
    },
    [],
  )
  return attach
}

type HostPhase = 'settings' | 'creating' | 'qr' | 'scan' | 'connecting'

export function HostScreen(props: {
  onConnected: (peer: Peer, color: Color | 'random') => void
  onBack: () => void
}) {
  const [color, setColor] = useState<Color | 'random'>('random')
  const [phase, setPhase] = useState<HostPhase>('settings')
  const [code, setCode] = useState<string>()
  const [error, setError] = useState<string>()
  const peer = useRef<Peer | null>(null)
  const attach = usePeerLifecycle(useCallback((p: Peer) => props.onConnected(p, color), [props, color]))

  const create = async () => {
    setError(undefined)
    setPhase('creating')
    try {
      const r = await createOffer()
      peer.current = r.peer
      attach(r.peer)
      setCode(r.code)
      setPhase('qr')
    } catch (e) {
      setError((e as Error).message)
      setPhase('settings')
    }
  }

  const onScanned = useCallback(async (text: string) => {
    const s = parseScanned(text)
    if (!s || s.kind !== 'a') {
      setError('Это не ответный код. Отсканируйте QR, который показал соперник после подключения.')
      setPhase('qr')
      return
    }
    setPhase('connecting')
    try {
      await acceptAnswer(peer.current!, s.code)
      setTimeout(() => {
        if (peer.current?.state !== 'open') {
          setError('Не удалось соединиться. Проверьте, что оба устройства в одной Wi-Fi сети.')
        }
      }, 12000)
    } catch (e) {
      setError((e as Error).message)
      setPhase('qr')
    }
  }, [])

  // Для автотестов в режиме разработки: подставить отсканированный текст
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as Record<string, unknown>).__chessScan = onScanned
  }, [onScanned])

  const qrStep = phase === 'qr' || phase === 'scan' || phase === 'connecting'
  return (
    <main className="page">
      <Hero
        compact
        onBack={props.onBack}
        eyebrow={qrStep ? 'Шаг 1 из 2' : 'Новая партия'}
        title={qrStep ? 'Покажите код' : 'Создать партию'}
        subtitle={
          qrStep
            ? 'Соперник наводит камеру телефона на код и открывает ссылку'
            : 'Выберите цвет — потом появится QR-код для соперника'
        }
      />
      <div className="content">
        {(phase === 'settings' || phase === 'creating') && (
          <Section title="Играю за">
            <div className="color-pick">
              {(['w', 'random', 'b'] as const).map((c) => (
                <button key={c} className={`color-opt ${color === c ? 'on' : ''}`} onClick={() => setColor(c)}>
                  <span className={`color-swatch ${c}`}>{c === 'w' ? '♔' : c === 'b' ? '♚' : '?'}</span>
                  {c === 'w' ? 'Белых' : c === 'b' ? 'Чёрных' : 'Случайно'}
                </button>
              ))}
            </div>
            <button className="btn primary big" onClick={create} disabled={phase === 'creating'}>
              <IconQr /> {phase === 'creating' ? 'Готовлю код…' : 'Показать QR-код'}
            </button>
          </Section>
        )}

        {phase === 'qr' && code && (
          <>
            <div className="card qr-card">
              <QrCode text={offerUrl(code)} />
            </div>
            <Section title="Шаг 2 из 2">
              <p className="hint">У соперника появится свой код — отсканируйте его, и партия начнётся.</p>
              <button className="btn primary big" onClick={() => { setError(undefined); setPhase('scan') }}>
                <IconCamera /> Сканировать ответ
              </button>
            </Section>
          </>
        )}

        {phase === 'scan' && (
          <div className="card qr-card">
            <QrScan onResult={onScanned} onCancel={() => setPhase('qr')} />
          </div>
        )}
        {phase === 'connecting' && !error && <p className="wait">Соединяемся…</p>}
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  )
}

type JoinPhase = 'scan' | 'creating' | 'qr'

export function JoinScreen(props: {
  initialOffer?: string
  onConnected: (peer: Peer) => void
  onBack: () => void
}) {
  const [phase, setPhase] = useState<JoinPhase>(props.initialOffer ? 'creating' : 'scan')
  const [code, setCode] = useState<string>()
  const [error, setError] = useState<string>()
  const attach = usePeerLifecycle(props.onConnected)
  const started = useRef(false)

  const join = useCallback(
    async (offer: string) => {
      setError(undefined)
      setPhase('creating')
      try {
        const r = await createAnswer(offer)
        attach(r.peer)
        setCode(r.code)
        setPhase('qr')
      } catch (e) {
        setError((e as Error).message)
        setPhase('scan')
      }
    },
    [attach],
  )

  useEffect(() => {
    if (props.initialOffer && !started.current) {
      started.current = true
      join(props.initialOffer)
    }
  }, [props.initialOffer, join])

  const onScanned = useCallback(
    (text: string) => {
      const s = parseScanned(text)
      if (!s || s.kind !== 'o') {
        setError('Это не код приглашения. Отсканируйте QR с экрана того, кто создал партию.')
        setPhase('scan')
        return
      }
      join(s.code)
    },
    [join],
  )

  return (
    <main className="page">
      <Hero
        compact
        onBack={props.onBack}
        eyebrow={phase === 'qr' ? 'Почти готово' : 'Присоединиться'}
        title={phase === 'qr' ? 'Ваш ответ' : 'Сканируйте код'}
        subtitle={
          phase === 'qr'
            ? 'Покажите этот код сопернику — он нажмёт «Сканировать ответ»'
            : 'Наведите камеру на QR-код с экрана соперника'
        }
      />
      <div className="content">
        {phase === 'scan' && (
          <div className="card qr-card">
            <QrScan onResult={onScanned} onCancel={props.onBack} />
          </div>
        )}
        {phase === 'creating' && <p className="wait">Готовлю ответ…</p>}
        {phase === 'qr' && code && (
          <>
            <div className="card qr-card">
              <QrCode text={answerText(code)} />
            </div>
            <p className="wait">Ожидаем подключения…</p>
          </>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  )
}
