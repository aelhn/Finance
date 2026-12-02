// Cloche à droite du logo : ce qui attend une action (lignes à confirmer, opérations sans catégorie, Urssaf, échéances).
// Un clic sur une ligne mène à l'écran concerné ; rien ne s'ouvre tout seul.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { useStore } from './data/store'
import { pendingItems, type Pending } from './data/pending'
import { formatCents, signedCents } from './data/money'
import { isoDay } from './data/demo'
import { useNav } from './nav'

const short = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

export default function PendingBell() {
  const data = useStore((s) => s.data)
  const { go, openOp } = useNav()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const today = isoDay(new Date())
  const items = useMemo(() => (data ? pendingItems(data, today) : []), [data, today])
  const count = items.reduce((t, p) => t + (p.kind === 'categorize' ? p.count : 1), 0)
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', out)
    window.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); window.removeEventListener('keydown', esc) }
  }, [open])

  const follow = (p: Pending) => {
    setOpen(false)
    if (p.kind === 'confirm') openOp(p.id, p.date.slice(0, 7), true)
    else if (p.kind === 'categorize') openOp(p.firstId, p.month, false)
    else if (p.kind === 'urssaf') { localStorage.setItem('fin-biz-tab', JSON.stringify('urssaf')); go('entreprise') }
    else if (p.kind === 'invest') { localStorage.setItem('fin-inv-account', JSON.stringify(p.accountId)); localStorage.setItem('fin-inv-tab', JSON.stringify('portfolio')); go('investissement') }
    else go('dettes')
  }
  const line = (p: Pending): [string, string, string | undefined, string | undefined] => {
    switch (p.kind) {
      case 'confirm': return ['À confirmer', p.label, signedCents(p.amountCents), short(p.date)]
      case 'categorize': return ['À catégoriser', `${p.count} opération${p.count > 1 ? 's' : ''} sans catégorie`, undefined, undefined]
      case 'urssaf': return [p.late ? 'Urssaf en retard' : 'Urssaf à payer', p.label, formatCents(p.amountCents), `avant le ${short(p.dueDate)}`]
      case 'installment': return ['Échéance', p.label, formatCents(p.amountCents), short(p.date)]
      case 'invest': return ['Achat à saisir', p.label, formatCents(p.amountCents), undefined]
    }
  }

  return (
    <div ref={box} style={{ position: 'relative', marginLeft: 'auto' }}>
      <button type="button" className={open ? 'bell on' : 'bell'} aria-label={`${count} élément${count > 1 ? 's' : ''} en attente`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bell size={18} />
        {count > 0 && <span className="bell-count">{count > 99 ? '99+' : count}</span>}
      </button>
      {open && (
        <div className="menu" role="menu" style={{ position: 'absolute', left: 0, top: 44, width: 380, padding: 8, gap: 4 }}>
          <strong style={{ fontSize: 13, padding: '6px 10px', color: 'var(--ink-2)' }}>En attente</strong>
          {items.map((p, i) => {
            const [tag, label, amount, when] = line(p)
            return (
              <button key={i} type="button" role="menuitem" className="mi" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '2px 12px', whiteSpace: 'normal' }} onClick={() => follow(p)}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: p.kind === 'urssaf' && p.late ? 'var(--orange)' : 'var(--yellow)' }}>{tag}</span>
                <span style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'right' }}>{when}</span>
                <span className="ell" title={label} style={{ fontWeight: 700 }}>{label}</span>
                <strong style={{ textAlign: 'right' }}>{amount}</strong>
              </button>
            )
          })}
          {!items.length && <span style={{ padding: '10px 12px', fontSize: 13, color: 'var(--muted)' }}>Rien en attente</span>}
        </div>
      )}
    </div>
  )
}
