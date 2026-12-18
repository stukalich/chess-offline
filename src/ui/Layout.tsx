import type { ReactNode } from 'react'
import { HeroPattern, IconBack } from './Icons'

/** Тёмно-синяя шапка со скруглённым низом, как в приложении-референсе */
export function Hero(props: {
  eyebrow?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  onBack?: () => void
  compact?: boolean
  children?: ReactNode
}) {
  return (
    <header className={`hero ${props.compact ? 'compact' : ''}`}>
      <HeroPattern />
      <div className="hero-inner">
        <div className="hero-top">
          {props.onBack ? (
            <button className="round-btn" onClick={props.onBack} aria-label="Назад">
              <IconBack />
            </button>
          ) : (
            <span className="brand-mark">♞</span>
          )}
          {props.eyebrow && <span className="eyebrow">{props.eyebrow}</span>}
        </div>
        <h1 className="hero-title">{props.title}</h1>
        {props.subtitle && <p className="hero-sub">{props.subtitle}</p>}
        {props.children}
      </div>
    </header>
  )
}

export function Section({ title, aside, children }: { title?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      {(title || aside) && (
        <div className="section-head">
          {title && <h2>{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}
