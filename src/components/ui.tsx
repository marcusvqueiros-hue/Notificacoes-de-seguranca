import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { animate, motion } from 'motion/react'
import { X } from 'lucide-react'
import { ChartTitleContext } from './Chart'

export function useCountUp(value: number, format: (v: number) => string) {
  const ref = useRef<HTMLSpanElement>(null)
  const prev = useRef(0)
  useEffect(() => {
    const c = animate(prev.current, value, {
      duration: 0.9,
      ease: 'easeOut',
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = format(Math.round(v))
      },
    })
    prev.current = value
    return () => c.stop()
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return ref
}

export function Counter({ value, format }: { value: number; format: (v: number) => string }) {
  const ref = useCountUp(value, format)
  return <span ref={ref}>{format(0)}</span>
}

export function Sparkline({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return <div className="h-8" />
  const max = Math.max(...data, 1)
  const w = 100
  const h = 28
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 3 - (v / max) * (h - 6)])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={color} opacity={0.14} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function KpiCard(p: {
  label: string
  value: number
  format: (v: number) => string
  icon: ReactNode
  color: string
  spark?: number[]
  hint?: string
  delay?: number
  onClick?: () => void
  active?: boolean
}) {
  return (
    <motion.button
      type="button"
      onClick={p.onClick}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: p.delay ?? 0, duration: 0.45 }}
      whileHover={{ y: -3 }}
      className={`card relative overflow-hidden p-4 text-left ${p.onClick ? 'cursor-pointer' : 'cursor-default'} ${p.active ? 'ring-2 ring-brand' : ''}`}
    >
      <div className="absolute -top-8 -right-8 h-24 w-24 rounded-full opacity-20 blur-2xl" style={{ background: p.color }} />
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-muted uppercase">{p.label}</span>
        <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${p.color} 16%, transparent)`, color: p.color }}>
          {p.icon}
        </span>
      </div>
      <div className="mt-2 font-display text-[1.45rem] leading-none whitespace-nowrap font-bold tracking-tight">
        <Counter value={p.value} format={p.format} />
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <span className="text-xs text-muted">{p.hint}</span>
        {p.spark && <div className="w-20 shrink-0"><Sparkline data={p.spark} color={p.color} /></div>}
      </div>
    </motion.button>
  )
}

export function Panel({
  title,
  subtitle,
  children,
  className = '',
  action,
  delay = 0,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  className?: string
  action?: ReactNode
  delay?: number
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.45 }}
      className={`card flex min-w-0 flex-col overflow-hidden ${className}`}
    >
      <header className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-1">
        <div>
          <h2 className="font-display text-sm font-semibold tracking-tight">{title}</h2>
          {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="min-h-0 flex-1 px-2 pb-2"><ChartTitleContext.Provider value={title}>{children}</ChartTitleContext.Provider></div>
    </motion.section>
  )
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Janelas abertas, na ordem: só a de cima responde a Esc/Tab (ex.: pedido de senha sobre um formulário). */
const modalStack: object[] = []

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const downOnBackdrop = useRef(false)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    // foco entra na janela (primeiro campo, se houver) e volta ao botão que a abriu quando ela fecha
    const t = setTimeout(() => (box.current?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea') ?? box.current)?.focus(), 60)
    const me = {}
    modalStack.push(me)
    const h = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== me) return
      if (e.key === 'Escape') { close.current(); return }
      if (e.key !== 'Tab' || !box.current) return
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null)
      if (!items.length) { e.preventDefault(); return }
      const first = items[0], last = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    addEventListener('keydown', h)
    return () => { modalStack.splice(modalStack.indexOf(me), 1); clearTimeout(t); removeEventListener('keydown', h); before?.focus?.() }
  }, [open])
  // portal: o cabeçalho tem backdrop-filter, que prenderia um elemento fixed dentro dele
  return createPortal(
    <>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-sm"
          onMouseDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget }}
          onClick={(e) => { if (downOnBackdrop.current && e.target === e.currentTarget) onClose() }}
        >
          <motion.div
            ref={box}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            role="dialog"
            aria-modal
            aria-label={title}
            className={`card max-h-[92vh] w-full overflow-auto outline-none ${wide ? 'max-w-3xl' : 'max-w-md'}`}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-5 py-3.5">
              <h2 className="font-display text-base font-semibold">{title}</h2>
              <button className="rounded-lg p-1 text-muted hover:bg-surface2 hover:text-ink" onClick={onClose} aria-label="Fechar">
                <X size={18} />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </>,
    document.body,
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-xs font-semibold text-muted">
      {label}
      <div className="mt-1 font-normal">{children}</div>
    </label>
  )
}

export function useDebounced<T>(v: T, ms = 200) {
  const [d, setD] = useState(v)
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms)
    return () => clearTimeout(t)
  }, [v, ms])
  return d
}
