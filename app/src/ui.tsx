// Composants partagés entre les écrans (repris de Workflow, adaptés à la DA Finance).
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'

// useState mémorisé (filtres, tris) : survit au changement de page et au redémarrage de l'appli.
export function useStored<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(`fin-${key}`); return s === null ? init : JSON.parse(s) } catch { return init } })
  const set = (x: T) => { setV(x); try { localStorage.setItem(`fin-${key}`, JSON.stringify(x)) } catch { /* stockage indisponible */ } }
  return [v, set] as const
}

/** Explication au survol (pas de texte d'aide dans l'interface, cahier 2 quater). */
export const Info = ({ text }: { text: string }) => <i className="info" title={text} aria-label={text}>i</i>

/** Liste déroulante stylée : texte centré dans un span, vrai select transparent par-dessus. */
export function Select<T extends string>({ value, options, onChange, label, className = 'selw', ariaLabel, disabled }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string; className?: string; ariaLabel: string; disabled?: boolean
}) {
  const shown = label ?? options.find((o) => o.value === value)?.label ?? ''
  return (
    <div className={className}>
      <span className="ell">{shown}</span>
      <ChevronDown size={16} aria-hidden="true" />
      <select aria-label={ariaLabel} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}

export const MONTH_NAMES = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
export const monthLabel = (m: string) => `${MONTH_NAMES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`
export const shiftMonth = (m: string, n: number) => {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Sélecteur de mois mis en avant à côté du titre. */
export const MonthPicker = ({ month, onChange }: { month: string; onChange: (m: string) => void }) => (
  <div className="month">
    <button type="button" aria-label="Mois précédent" onClick={() => onChange(shiftMonth(month, -1))}><ChevronLeft size={18} /></button>
    <span>{monthLabel(month)}</span>
    <button type="button" aria-label="Mois suivant" onClick={() => onChange(shiftMonth(month, 1))}><ChevronRight size={18} /></button>
  </div>
)

/** Sélecteur d'année (Entreprise, Capital). */
export const YearPicker = ({ year, onChange }: { year: number; onChange: (y: number) => void }) => (
  <div className="month">
    <button type="button" aria-label="Année précédente" onClick={() => onChange(year - 1)}><ChevronLeft size={18} /></button>
    <span style={{ minWidth: 100 }}>{year}</span>
    <button type="button" aria-label="Année suivante" onClick={() => onChange(year + 1)}><ChevronRight size={18} /></button>
  </div>
)

/** Fenêtre modale : fond bloqué et flouté ; Échap ferme, Entrée valide (hors zone de texte). */
export function Modal({ label, width = 560, onClose, onEnter, children }: { label: string; width?: number; onClose: () => void; onEnter?: () => void; children: ReactNode }) {
  const keys = useRef({ onClose, onEnter })
  useEffect(() => { keys.current = { onClose, onEnter } })
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); keys.current.onClose() }
      if (e.key === 'Enter' && keys.current.onEnter && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); keys.current.onEnter() }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  return createPortal(
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={label} style={{ width }}>{children}</div>
    </div>, document.body)
}

export type MenuItem = { label: string; onClick: () => void; danger?: boolean } | 'sep'
/** Menu du clic droit, à la position du pointeur ; un clic ailleurs ou Échap le ferme. */
export function ContextMenu({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement | null>(null)
  // Reste dans la fenêtre : recalé à la première mesure, sans nouveau rendu.
  const place = (el: HTMLDivElement | null) => {
    ref.current = el
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.left = `${Math.min(x, innerWidth - r.width - 8)}px`
    el.style.top = `${Math.min(y, innerHeight - r.height - 8)}px`
  }
  useEffect(() => {
    const out = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', out)
    window.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); window.removeEventListener('keydown', esc) }
  }, [x, y, onClose])
  return createPortal(
    <div ref={place} className="menu" role="menu" style={{ left: x, top: y }}>
      {items.map((it, i) => it === 'sep' ? <hr key={i} /> : (
        <button key={i} type="button" role="menuitem" className={it.danger ? 'mi danger' : 'mi'} onClick={() => { onClose(); it.onClick() }}>{it.label}</button>
      ))}
    </div>, document.body)
}

/** Squelette d'une page (titre, 4 cartes, zone principale) : blocs gris au reflet qui glisse (ECRANS.md 0, Animations). */
export const Skeleton = () => (
  <div style={{ display: 'contents' }} aria-busy="true" aria-label="Chargement">
    <div className="skel" style={{ height: 44, width: 320, borderRadius: 14, flex: 'none' }} />
    <div className="cards">{[0, 1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 92, borderRadius: 22 }} />)}</div>
    <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 480px', gap: 20 }}><div className="skel" /><div className="skel" /></div>
  </div>
)

/** Squelette d'abord, puis la page (et ses calculs) juste après, ses blocs arrivant l'un après l'autre.
 *  Remonté à chaque page et à chaque mois (clé posée par l'appelant). */
export function Deferred({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => { const t = setTimeout(() => setReady(true), 180); return () => clearTimeout(t) }, [])
  return ready ? <div className="enter" style={{ display: 'contents' }}>{children}</div> : <Skeleton />
}

/** Montant d'une carte qui défile de 0 jusqu'à sa valeur à l'arrivée (0,7 s, au format final) ; ensuite, les changements
 *  s'affichent directement. Seuls les textes en € ou en % défilent (pas une date). */
export function CountUp({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const played = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current!
    const m = /\d[\d\s]*(?:,\d+)?/.exec(text)
    if (played.current || !m || !/[€%]/.test(text) || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = text; return }
    const decimals = m[0].split(',')[1]?.length ?? 0
    const target = Number(m[0].replace(/\s/g, '').replace(',', '.'))
    const nf = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    const at = (v: number) => `${text.slice(0, m.index)}${nf.format(v)}${text.slice(m.index + m[0].length)}`
    const start = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 700)
      el.textContent = k < 1 ? at(target * (1 - (1 - k) ** 3)) : text
      if (k < 1) raf = requestAnimationFrame(step)
      else played.current = true // pas avant la fin : un démontage en cours de route (StrictMode) rejoue l'animation
    }
    el.textContent = at(0)
    raf = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); el.textContent = text }
  }, [text])
  return <span ref={ref} />
}
