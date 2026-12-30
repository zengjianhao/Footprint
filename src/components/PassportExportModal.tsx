import { useEffect, useState } from 'react'
import type { FootprintDataset } from '../data/footprints'
import type { StarMapSnapshot } from '../map/StarMap'
import './passportExportModal.css'

interface PassportExportModalProps {
  isOpen: boolean
  snapshot: StarMapSnapshot | null
  dataset: FootprintDataset
  focusLabel?: string
  onClose: () => void
}

function dateStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

interface RenderResult {
  snapshot: StarMapSnapshot
  previewUrl: string | null
  pngBlob: Blob | null
  error: string | null
}

export function PassportExportModal({
  isOpen,
  snapshot,
  dataset,
  focusLabel,
  onClose,
}: PassportExportModalProps) {
  const [renderResult, setRenderResult] = useState<RenderResult | null>(null)
  const [copied, setCopied] = useState(false)

  const canCopyImage =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write) &&
    typeof ClipboardItem !== 'undefined'

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen || !snapshot) return
    let cancelled = false

    import('../map/exportStarMap')
      .then(({ renderFootprintPosterBlob }) =>
        renderFootprintPosterBlob({ snapshot, dataset, focusLabel }),
      )
      .then(({ blob, dataUrl }) => {
        if (!cancelled) {
          setRenderResult({ snapshot, pngBlob: blob, previewUrl: dataUrl, error: null })
          setCopied(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRenderResult({
            snapshot,
            pngBlob: null,
            previewUrl: null,
            error: err instanceof Error ? err.message : 'Failed to render poster',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, snapshot, dataset, focusLabel])

  if (!isOpen) return null

  const activeResult = snapshot && renderResult?.snapshot === snapshot ? renderResult : null
  const rendering = !activeResult
  const previewUrl = activeResult?.previewUrl ?? null
  const pngBlob = activeResult?.pngBlob ?? null
  const error = activeResult?.error ?? null

  const filename = focusLabel
    ? `footprint-passport-${focusLabel}-${dateStamp(new Date())}.png`
    : `footprint-passport-${dateStamp(new Date())}.png`

  const handleDownload = () => {
    if (!pngBlob) return
    const url = URL.createObjectURL(pngBlob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }

  const handleCopy = async () => {
    if (!pngBlob || !canCopyImage) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })])
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // 浏览器限制剪贴板写入时静默降级
    }
  }

  return (
    <div
      className="export-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Export Footprint Passport Poster"
        className="export-modal"
      >
        <div className="export-modal__head">
          <div>
            <h2 className="export-modal__title">EXPORT PASSPORT</h2>
            <p className="export-modal__meta">
              2400 × 3200 PNG · {focusLabel ?? 'ALL-TIME'}
            </p>
          </div>
          <button
            type="button"
            className="export-modal__close"
            onClick={onClose}
            aria-label="Close export modal"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className="export-modal__preview-wrap">
          <div className="export-modal__preview-frame">
            {rendering || !snapshot ? (
              <div className="export-modal__state">Rendering high-res poster...</div>
            ) : error ? (
              <div className="export-modal__state is-error">{error}</div>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt="Footprint Passport poster preview"
                className="export-modal__img"
              />
            ) : null}
          </div>
        </div>

        <div className="export-modal__foot">
          <span className="export-modal__hint">3:4 High-Res PNG</span>
          <div className="export-modal__actions">
            {canCopyImage && (
              <button
                type="button"
                className="export-modal__btn export-modal__btn--ghost"
                disabled={!pngBlob || rendering}
                onClick={handleCopy}
              >
                {copied ? 'Copied' : 'Copy Image'}
              </button>
            )}
            <button
              type="button"
              className="export-modal__btn export-modal__btn--primary"
              disabled={!pngBlob || rendering}
              onClick={handleDownload}
            >
              Download PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
