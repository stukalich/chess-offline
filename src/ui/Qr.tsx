import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import QrScanner from 'qr-scanner'

export function QrCode({ text }: { text: string }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__chessQr = text
    QRCode.toDataURL(text, { errorCorrectionLevel: 'L', margin: 2, width: 720 }).then(setUrl)
  }, [text])
  return <div className="qr">{url ? <img src={url} alt="QR-код" /> : <div className="qr-ph" />}</div>
}

export function QrScan({ onResult, onCancel }: { onResult: (text: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const done = useRef(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    const scanner = new QrScanner(
      video.current!,
      (r) => {
        if (done.current) return
        done.current = true
        onResult(r.data)
      },
      { preferredCamera: 'environment', highlightScanRegion: true, returnDetailedScanResult: true },
    )
    scanner.start().catch(() =>
      setError('Нет доступа к камере. Разрешите доступ в настройках браузера (нужен HTTPS).'),
    )
    return () => {
      scanner.stop()
      scanner.destroy()
    }
  }, [onResult])

  return (
    <div className="scan">
      {error ? <p className="error">{error}</p> : <video ref={video} playsInline muted />}
      <button className="btn ghost" onClick={onCancel}>
        Отмена
      </button>
    </div>
  )
}
