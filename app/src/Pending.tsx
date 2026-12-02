// Cloche à droite du logo : ce qui attend une action (lignes à confirmer, opérations sans catégorie, Urssaf, échéances).
// Un clic sur une ligne mène à l'écran concerné ; rien ne s'ouvre tout seul.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell, X } from 'lucide-react'
import { create } from 'zustand'
import { useStore } from './data/store'
import { pendingItems, pendingKey, type Pending } from './data/pending'
import type { Data } from './data/schema'
import { formatCents, signedCents } from './data/money'
import { isoDay } from './data/demo'
import { useNav } from './nav'

const short = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

// Éléments retirés à la main (croix) : mémorisés sur ce poste, partagés entre la cloche et l'Accueil.
const DISMISSED = 'fin-dismissed'
const useDismissed = create<{ keys: string[]; dismiss: (key: string) => void }>((set) => ({
  keys: JSON.parse(localStorage.getItem(DISMISSED) ?? '[]') as string[],
  dismiss: (key) => set((s) => {
    const keys = [...s.keys, key].slice(-500) // ponytail: les 500 derniers suffisent, une clé périmée ne revient jamais
    localStorage.setItem(DISMISSED, JSON.stringify(keys))
    return { keys }
  }),
}))

/** Éléments en attente encore affichés (ni réglés, ni retirés) et la fonction pour en retirer un. */
export function usePending(data: Data | null, today: string) {
  const { keys, dismiss } = useDismissed()
  const items = useMemo(() => (data ? pendingItems(data, today).filter((p) => !keys.includes(pendingKey(p))) : []), [data, today, keys])
  return { items, dismiss: (p: Pending) => dismiss(pendingKey(p)) }
}

/** Croix rouge qui retire un élément de la liste. */
export const DismissButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" aria-label="Retirer de la liste" title="Retirer de la liste" onClick={onClick}
    style={{ width: 24, height: 24, flex: '0 0 auto', border: 0, borderRadius: '50%', background: 'transparent', color: '#E5675A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <X size={15} strokeWidth={2.5} />
  </button>
)

/** Mène à l'endroit où compléter un élément en attente (cloche et widget « À faire » de l'Accueil). */
export function usePendingFollow(before?: () => void) {
  const { go, openOp } = useNav()
  const store = (key: string, v: string) => localStorage.setItem(key, JSON.stringify(v))
  return (p: Pending) => {
    before?.()
    if (p.kind === 'confirm') openOp(p.id, p.date.slice(0, 7), true)
    else if (p.kind === 'categorize') openOp(p.firstId, p.month, false)
    else if (p.kind === 'urssaf') { store('fin-biz-tab', 'urssaf'); go('entreprise') }
    else if (p.kind === 'invest' || p.kind === 'deposit') { store('fin-inv-account', p.accountId); store('fin-inv-tab', 'portfolio'); go('investissement') }
    else go('dettes')
  }
}

/** [étiquette, libellé, montant, quand] d'un élément en attente. */
export function pendingLine(p: Pending): [string, string, string | undefined, string | undefined] {
  switch (p.kind) {
    case 'confirm': return ['À confirmer', p.label, signedCents(p.amountCents), short(p.date)]
    case 'categorize': return ['À catégoriser', `${p.count} opération${p.count > 1 ? 's' : ''} sans catégorie`, undefined, undefined]
    case 'urssaf': return [p.late ? 'Urssaf en retard' : 'Urssaf à payer', p.label, formatCents(p.amountCents), `avant le ${short(p.dueDate)}`]
    case 'installment': return ['Échéance', p.label, formatCents(p.amountCents), short(p.date)]
    case 'invest': return ['Achat à saisir', p.label, formatCents(p.amountCents), undefined]
    case 'deposit': return ['Versement visé', p.label, formatCents(p.amountCents), undefined]
    case 'tricount': return ['Tricount', p.label, signedCents(p.amountCents), undefined]
  }
}

export default function PendingBell() {
  const data = useStore((s) => s.data)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const today = isoDay(new Date())
  const { items, dismiss } = usePending(data, today)
  const count = items.reduce((t, p) => t + (p.kind === 'categorize' ? p.count : 1), 0)
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', out)
    window.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); window.removeEventListener('keydown', esc) }
  }, [open])

  const follow = usePendingFollow(() => setOpen(false))

  return (
    <div ref={box} style={{ position: 'relative', marginLeft: 'auto' }}>
      <button type="button" className={open ? 'bell on' : 'bell'} aria-label={`${count} élément${count > 1 ? 's' : ''} en attente`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bell size={18} />
        {count > 0 && <span className="bell-count">{count > 99 ? '99+' : count}</span>}
      </button>
      {open && (
        <div className="menu" role="menu" style={{ position: 'absolute', left: 0, top: 44, width: 380, padding: 8, gap: 4 }}>
          <strong style={{ fontSize: 13, padding: '6px 10px', color: 'var(--ink-2)' }}>En attente</strong>
          {items.map((p) => {
            const [tag, label, amount, when] = pendingLine(p)
            return (
              <div key={pendingKey(p)} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <DismissButton onClick={() => dismiss(p)} />
                <button type="button" role="menuitem" className="mi grow" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '2px 12px', whiteSpace: 'normal', minWidth: 0 }} onClick={() => follow(p)}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: p.kind === 'urssaf' && p.late ? 'var(--orange)' : 'var(--yellow)' }}>{tag}</span>
                  <span style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'right' }}>{when}</span>
                  <span className="ell" title={label} style={{ fontWeight: 700 }}>{label}</span>
                  <strong style={{ textAlign: 'right' }}>{amount}</strong>
                </button>
              </div>
            )
          })}
          {!items.length && <span style={{ padding: '10px 12px', fontSize: 13, color: 'var(--muted)' }}>Rien en attente</span>}
        </div>
      )}
    </div>
  )
}
