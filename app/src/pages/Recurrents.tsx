// Écran Récurrents (maquette Recurrents, ECRANS.md 4) : modèles indépendants des mois, ajoutés « à confirmer » à chaque
// nouveau mois. Rien ne change dans les mois passés quand on modifie, désactive ou supprime un modèle.
import { useMemo, useRef, useState } from 'react'
import { useStore } from '../data/store'
import { formatCents, signedCents } from '../data/money'
import { frequencyLabel, recurringStats } from '../data/recurrings'
import { fold } from '../data/edit'
import type { Recurring } from '../data/schema'
import { ContextMenu, CountUp, Info, useStored, type MenuItem } from '../ui'
import { accountShort } from './Operations'
import RecurringDialog from './RecurringDialog'

type SortKey = 'day' | 'amount' | 'label' | 'category' | 'account' | 'frequency'
const ORDER = { monthly: 0, quarterly: 1, yearly: 2 }

export default function Recurrents() {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const [sort, setSort] = useStored<{ key: SortKey; desc: boolean }>('rec-sort', { key: 'day', desc: false })
  const [sel, setSel] = useState<string[]>([])
  const anchor = useRef<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [dialog, setDialog] = useState<{ id?: string; copy?: boolean } | null>(null)
  const today = new Date().getDate()
  const [day, setDay] = useState<number | null>(null)

  const cats = new Map(data.settings.categories.map((c) => [c.id, c]))
  const accounts = new Map(data.accounts.map((a) => [a.id, a]))
  const stats = useMemo(() => recurringStats(data), [data])
  const rows = useMemo(() => {
    const val = (r: Recurring): string | number => {
      switch (sort.key) {
        case 'amount': return r.amountCents
        case 'label': return fold(r.label)
        case 'category': return fold(cats.get(r.categoryId)?.name ?? '')
        case 'account': return fold(accountShort(accounts.get(r.accountId)))
        case 'frequency': return ORDER[r.frequency] * 100 + r.day
        default: return ORDER[r.frequency] * 100 + r.day // mensuels d'abord, puis trimestriels et annuels, par jour
      }
    }
    return [...data.recurrings].sort((a, b) => { const x = val(a), y = val(b); const c = x < y ? -1 : x > y ? 1 : 0; return sort.desc ? -c : c })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cats et accounts découlent de data
  }, [data, sort])

  // Calendrier : récurrents actifs par jour du mois ; jour choisi par défaut = le prochain jour de prélèvement.
  const byDay = new Map<number, Recurring[]>()
  for (const r of data.recurrings) if (r.active) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r])
  const days = [...byDay.keys()].sort((a, b) => a - b)
  const shownDay = day ?? days.find((x) => x >= today) ?? days[0] ?? null
  const ofDay = shownDay ? byDay.get(shownDay) ?? [] : []

  const pick = (e: React.MouseEvent, id: string) => {
    if (e.shiftKey && anchor.current) {
      const ids = rows.map((r) => r.id), a = ids.indexOf(anchor.current), b = ids.indexOf(id)
      if (a >= 0 && b >= 0) { setSel(ids.slice(Math.min(a, b), Math.max(a, b) + 1)); return }
    }
    anchor.current = id
    setSel([id])
  }
  const setActive = (ids: string[], active: boolean) => update((d) => ({ ...d, recurrings: d.recurrings.map((r) => (ids.includes(r.id) ? { ...r, active } : r)) }))
  const remove = (ids: string[]) => {
    const one = data.recurrings.find((r) => r.id === ids[0])
    const q = ids.length > 1 ? `Supprimer les ${ids.length} récurrents ?` : `Supprimer « ${one?.label} » ?`
    if (!window.confirm(`${q} Les opérations déjà créées restent.`)) return
    // Les opérations gardent leur origine (source « recurring ») ; seul le lien vers le modèle disparaît.
    update((d) => ({
      ...d, recurrings: d.recurrings.filter((r) => !ids.includes(r.id)),
      operations: d.operations.map((o) => { if (!o.recurringId || !ids.includes(o.recurringId)) return o; const { recurringId: _r, ...rest } = o; void _r; return rest }),
    }))
    setSel([])
  }
  const menuItems = (): MenuItem[] => {
    const one = sel.length === 1 ? data.recurrings.find((r) => r.id === sel[0]) : undefined
    const anyActive = sel.some((id) => data.recurrings.find((r) => r.id === id)?.active)
    return [
      ...(one ? [{ label: 'Modifier…', onClick: () => setDialog({ id: one.id }) }, { label: 'Dupliquer', onClick: () => setDialog({ id: one.id, copy: true }) }] : []),
      { label: anyActive ? (sel.length > 1 ? `Désactiver les ${sel.length}` : 'Désactiver') : (sel.length > 1 ? `Activer les ${sel.length}` : 'Activer'), onClick: () => setActive(sel, !anyActive) },
      'sep',
      { label: sel.length > 1 ? `Supprimer les ${sel.length}` : 'Supprimer', danger: true, onClick: () => remove(sel) },
    ]
  }

  const heads: { key: SortKey; label: string; align: 'left' | 'center' | 'right'; cls: string }[] = [
    { key: 'day', label: 'Jour', align: 'center', cls: 'fit' }, { key: 'amount', label: 'Montant', align: 'right', cls: 'fit' },
    { key: 'label', label: 'Libellé', align: 'left', cls: 'grow' }, { key: 'category', label: 'Catégorie', align: 'center', cls: 'fit' },
    { key: 'account', label: 'Compte', align: 'center', cls: 'fit' }, { key: 'frequency', label: 'Fréquence', align: 'center', cls: 'fit' },
  ]
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`
  const cards = [
    // Pas de phrase sous les montants : le détail est dans le « i » au survol.
    { label: 'Chaque mois', value: formatCents(stats.monthlyCents), tip: plural(stats.monthlyCount, 'récurrent mensuel actif', 'récurrents mensuels actifs'), hl: true },
    { label: 'Actifs', value: String(stats.activeCount), tip: plural(stats.inactiveCount, 'récurrent désactivé', 'récurrents désactivés') },
    { label: 'Annuels et trimestriels', value: formatCents(stats.othersYearCents), tip: `Par an ; soit ${formatCents(stats.othersPerMonthCents)} par mois` },
    { label: 'Coût sur un an', value: formatCents(stats.yearCents), tip: 'Tous les récurrents actifs, sur douze mois' },
  ]

  return (
    <>
      <div className="head">
        <h1>Récurrents</h1>
        <span className="grow" />
        <button type="button" className="pill ac" onClick={() => setDialog({})}>Nouveau récurrent</button>
      </div>

      <div className="cards">
        {cards.map((c) => (
          <div key={c.label} className={c.hl ? 'card hl' : 'card'}>
            <div className="lbl">{c.label}<Info text={c.tip} /></div>
            <strong><CountUp text={c.value} /></strong>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 20, flex: 1, minHeight: 0 }}>
        <section className="panel" style={{ flex: '1 1 auto', minWidth: 0, padding: '20px 22px 8px', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <strong style={{ fontSize: 16 }}>Modèles récurrents</strong>
            <Info text="Chaque modèle actif est ajouté « à confirmer » à chaque nouveau mois où il tombe. Modifier, désactiver ou supprimer un modèle ne change pas les mois passés." />
          </div>
          <div className="scroll">
            <table className="t">
              <thead><tr>
                {heads.map((h) => (
                  <th key={h.key} className={h.cls} style={{ textAlign: h.align }} onClick={() => setSort({ key: h.key, desc: sort.key === h.key ? !sort.desc : false })}>
                    {h.label}<span style={{ display: 'inline-block', width: 14, color: 'var(--accent)' }}>{sort.key === h.key ? (sort.desc ? '↓' : '↑') : ''}</span>
                  </th>
                ))}
                <th className="fit" style={{ textAlign: 'center', cursor: 'default' }}>Actif</th>
              </tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const c = cats.get(r.categoryId)
                  return (
                    <tr key={r.id} className={['in', sel.includes(r.id) && 'sel', !r.active && 'planned'].filter(Boolean).join(' ')} style={{ animationDelay: `${Math.min(i, 12) * 0.025}s` }}
                      onClick={(e) => pick(e, r.id)} onDoubleClick={() => setDialog({ id: r.id })}
                      onContextMenu={(e) => { e.preventDefault(); if (!sel.includes(r.id)) { anchor.current = r.id; setSel([r.id]) } setMenu({ x: e.clientX, y: e.clientY }) }}>
                      <td className="fit" style={{ textAlign: 'center', fontWeight: 700 }}>le {r.day}</td>
                      <td className="fit" style={{ textAlign: 'right', fontWeight: 800, color: r.amountCents > 0 && r.active ? 'var(--green)' : undefined }}>{signedCents(r.amountCents)}</td>
                      <td className="grow"><span className="ell" title={r.label} style={{ fontWeight: 700, display: 'block' }}>{r.label}</span></td>
                      <td className="fit" style={{ textAlign: 'center' }}><span className="tag" style={{ background: `${c?.color ?? '#939CA8'}26`, color: c?.color ?? '#939CA8' }}>{c?.name ?? '—'}</span></td>
                      <td className="fit" style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 13 }}>{accountShort(accounts.get(r.accountId))}</td>
                      <td className="fit" style={{ textAlign: 'center', color: 'var(--ink-2)', fontSize: 13 }}>{frequencyLabel(r)}</td>
                      <td className="fit" style={{ textAlign: 'center' }}>
                        <button type="button" role="switch" aria-checked={r.active} aria-label={`${r.active ? 'Désactiver' : 'Activer'} ${r.label}`} className={r.active ? 'sw on' : 'sw'}
                          onClick={(e) => { e.stopPropagation(); setActive([r.id], !r.active) }}><span /></button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!rows.length && <div style={{ textAlign: 'center', color: 'var(--muted)', padding: 40, fontSize: 14 }}>Aucun récurrent</div>}
          </div>
        </section>

        <section className="panel" style={{ flex: '0 0 420px', padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 }}>
          <strong style={{ fontSize: 16 }}>Jours de prélèvement</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
            {Array.from({ length: 31 }, (_, k) => k + 1).map((n) => {
              const list = byDay.get(n) ?? []
              return (
                <button key={n} type="button" className={shownDay === n ? 'cal on' : 'cal'} disabled={!list.length} onClick={() => setDay(n)}
                  title={list.map((r) => `${r.label} · ${signedCents(r.amountCents)}`).join('\n') || undefined}>
                  <span>{n}</span>
                  <span style={{ display: 'flex', gap: 3, height: 6 }}>{list.slice(0, 4).map((r) => <i key={r.id} style={{ background: cats.get(r.categoryId)?.color ?? 'var(--muted)' }} />)}</span>
                </button>
              )
            })}
          </div>
          <div style={{ height: 1, background: 'var(--card-3)' }} />
          {shownDay && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <strong style={{ fontSize: 15 }}>Le {shownDay} du mois</strong>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{signedCents(ofDay.reduce((t, r) => t + r.amountCents, 0))}</span>
              </div>
              <div className="scroll" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {ofDay.map((r) => (
                  <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, borderRadius: 10, background: 'var(--card-2)', padding: '10px 12px', fontSize: 13 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: cats.get(r.categoryId)?.color, flex: '0 0 auto' }} />
                    <span className="ell grow" style={{ fontWeight: 700 }} title={r.label}>{r.label}</span>
                    {r.frequency !== 'monthly' && <span style={{ color: 'var(--muted)', fontSize: 12 }}>{frequencyLabel(r).replace(/^\S+ · /, '')}</span>}
                    <strong style={{ whiteSpace: 'nowrap' }}>{signedCents(r.amountCents)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
      {menu && sel.length > 0 && <ContextMenu x={menu.x} y={menu.y} items={menuItems()} onClose={() => setMenu(null)} />}
      {dialog && <RecurringDialog id={dialog.id} copy={dialog.copy} onClose={() => setDialog(null)} onSaved={(id) => { setSel([id]); anchor.current = id }} />}
    </>
  )
}

