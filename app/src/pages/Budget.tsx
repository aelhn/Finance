// Écran Budget (maquette Budget, ECRANS.md 3) : enveloppes par catégorie, modifiables en ligne ; répartition du revenu
// face au repère 50 / 30 / 20 ; épargne possible recalculée en direct, suggestions en texte, rien d'appliqué tout seul.
import { useMemo, useState } from 'react'
import { useStore } from '../data/store'
import { average3, budgetSummary, copyEnvelopes, setEnvelope } from '../data/budget'
import { editCents, formatCents, parseAmount, signedCents } from '../data/money'
import { MONTHS_SHORT } from '../data/recurrings'
import { currentMonth, useNav } from '../nav'
import { CountUp, Info, MONTH_NAMES, MonthPicker, shiftMonth } from '../ui'

const monthName = (m: string) => MONTH_NAMES[Number(m.slice(5)) - 1].toLowerCase()
const short = (m: string) => MONTHS_SHORT[Number(m.slice(5)) - 1]

export default function Budget() {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const { month, setMonth } = useNav()
  const now = new Date()
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()
  const cur = currentMonth()
  const elapsed = month < cur ? 1 : month > cur ? 0 : now.getDate() / days
  const daysLeft = month < cur ? 0 : month > cur ? days : days - now.getDate() + 1
  const sameDay = month === cur ? now.getDate() : undefined // mois en cours : comparé au mois précédent au même jour
  const s = useMemo(() => budgetSummary(data, month, elapsed, daysLeft, sameDay), [data, month, elapsed, daysLeft, sameDay])
  const prev = shiftMonth(month, -1)
  const hasPrev = data.budgets.some((b) => b.month === prev)
  const avgs = useMemo(() => new Map(s.rows.map((r) => [r.category.id, average3(data, month, r.category.id)])), [data, month, s.rows])
  const saved = s.groups.find((g) => g.id === 'savings')!.spentCents
  const range = `${short(shiftMonth(month, -3))} – ${short(prev)}`

  const copy = () => {
    if (s.rows.some((r) => r.envelopeCents !== undefined) && !window.confirm(`Remplacer les enveloppes de ${monthName(month)} par celles de ${monthName(prev)} ?`)) return
    update((d) => copyEnvelopes(d, prev, month))
  }
  const tips = s.rows.filter((r) => r.group !== 'savings' && r.envelopeCents !== undefined && Math.abs(r.envelopeCents - (avgs.get(r.category.id) ?? 0)) >= 1000).slice(0, 3)
  const cards = [
    { label: 'Revenu du mois', value: formatCents(s.income), color: 'var(--green)', tip: 'Revenus du mois repris d’Opérations (le salaire reçu en fin de mois précédent compte ici).' },
    { label: 'Enveloppes', value: formatCents(s.allocated), tip: s.toAllocate === 0 ? 'Tout le revenu est attribué.' : s.toAllocate > 0 ? `${formatCents(s.toAllocate)} encore à attribuer.` : `${formatCents(-s.toAllocate)} attribués en trop par rapport au revenu.` },
    { label: 'Dépensé', value: formatCents(s.spentTotal), tip: s.expenseEnvelopes ? `${Math.round((s.spentTotal / s.expenseEnvelopes) * 100)} % des enveloppes de dépenses.` : 'Aucune enveloppe de dépenses.' },
    { label: 'Reste à dépenser', value: s.remaining < 0 ? signedCents(s.remaining) : formatCents(s.remaining), hl: true, color: s.remaining < 0 ? 'var(--orange)' : undefined,
      tip: daysLeft > 0 && month <= cur ? `${formatCents(s.perDay)} par jour pendant ${daysLeft} jour${daysLeft > 1 ? 's' : ''}.` : month > cur ? 'Mois à venir.' : 'Mois terminé.' },
  ]

  return (
    <>
      <div className="head">
        <h1>Budget</h1>
        <MonthPicker month={month} onChange={setMonth} />
        <span className="grow" />
        <button type="button" className="pill ac" disabled={!hasPrev} onClick={copy}>Copier le mois précédent</button>
      </div>

      <div className="cards">
        {cards.map((c) => (
          <div key={c.label} className={c.hl ? 'card hl' : 'card'}>
            <div className="lbl">{c.label}<Info text={c.tip} /></div>
            <strong style={{ color: c.color }}><CountUp text={c.value} /></strong>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 20, flex: 1, minHeight: 0 }}>
        <section className="panel" style={{ flex: '1 1 auto', minWidth: 0, padding: '20px 14px 8px', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 8px' }}>
            <strong style={{ fontSize: 16 }}>Enveloppes du mois</strong>
            <Info text="Cliquez sur une enveloppe pour en changer le montant. Le « i » d’une catégorie donne la moyenne des 3 mois précédents." />
          </div>
          <div className="scroll">
            <table className="t">
              <thead><tr>
                <th className="grow" style={{ textAlign: 'left', cursor: 'default', paddingLeft: 36 }}>Catégorie</th>
                <th className="fit" style={{ textAlign: 'right', cursor: 'default' }}>Enveloppe</th>
                <th className="fit" style={{ textAlign: 'right', cursor: 'default' }}>Dépensé</th>
                <th className="fit" style={{ textAlign: 'left', cursor: 'default', minWidth: 300 }}>Avancement</th>
                <th className="fit" style={{ textAlign: 'right', cursor: 'default' }}>Reste</th>
                <th className="fit" style={{ textAlign: 'right', cursor: 'default' }} title={sameDay ? `Comparé au ${sameDay} ${monthName(prev)}` : undefined}>vs {short(prev)}</th>
              </tr></thead>
              {s.groups.map((g) => {
                const rows = s.rows.filter((r) => r.group === g.id)
                if (!rows.length) return null
                const savings = g.id === 'savings'
                return (
                  <tbody key={g.id}>
                    <tr className="grp"><td colSpan={6}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{savings ? 'Épargne · mis de côté' : g.label}</span>
                        <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 700 }}>{formatCents(g.spentCents)} sur {formatCents(g.envelopeCents)}</span>
                      </div>
                    </td></tr>
                    {rows.map((r) => {
                      const env = r.envelopeCents ?? 0
                      const ratio = env ? r.spentCents / env : r.spentCents > 0 ? Infinity : 0
                      const rest = env - r.spentCents
                      const color = savings ? 'var(--teal)' : ratio > 1 ? 'var(--orange)' : ratio > elapsed + 0.1 ? 'var(--yellow)' : 'var(--green)'
                      const delta = r.prevCents ? Math.round(((r.spentCents - r.prevCents) / r.prevCents) * 100) : null
                      const good = delta !== null && (delta > 0) === savings
                      const pace = !savings && elapsed > 0 && elapsed < 1 ? `À ce rythme : ${formatCents(Math.round(r.spentCents / elapsed))} en fin de mois` : undefined
                      return (
                        <tr key={r.category.id} className="in">
                          <td className="grow">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, paddingLeft: 6 }}>
                              <span style={{ width: 12, height: 12, borderRadius: 4, background: r.category.color, flex: '0 0 auto' }} />
                              <span className="ell" style={{ fontWeight: 700 }} title={r.category.name}>{r.category.name}</span>
                              <Info text={`Moyenne des 3 derniers mois : ${formatCents(avgs.get(r.category.id) ?? 0)} (${range})`} />
                            </div>
                          </td>
                          <td className="fit"><EnvelopeInput key={`${month}-${r.category.id}`} cents={r.envelopeCents} onChange={(c) => update((d) => setEnvelope(d, month, r.category.id, c))} /></td>
                          <td className="fit" style={{ textAlign: 'right', fontWeight: 800 }}>{formatCents(r.spentCents)}</td>
                          <td className="fit" title={pace}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <span className="bar"><span style={{ width: `${Math.min(100, Math.round(ratio * 100))}%`, background: color }} /></span>
                              <span style={{ width: 44, textAlign: 'right', fontSize: 12, fontWeight: 700, color: ratio > 1 && !savings ? 'var(--orange)' : 'var(--muted)' }}>{env ? `${Math.round(ratio * 100)} %` : '—'}</span>
                            </div>
                          </td>
                          <td className="fit" style={{ textAlign: 'right', fontWeight: 800, color: savings ? (rest < 0 ? 'var(--green)' : 'var(--muted)') : rest < 0 ? 'var(--orange)' : undefined }}
                            title={savings && rest < 0 ? 'Mis de côté au-delà de l’enveloppe' : undefined}>
                            {savings && rest < 0 ? signedCents(-rest) : rest < 0 ? signedCents(rest) : formatCents(rest)}
                          </td>
                          <td className="fit" style={{ textAlign: 'right', fontSize: 12, fontWeight: 800, color: delta === null || delta === 0 ? 'var(--muted)' : good ? 'var(--green)' : 'var(--orange)' }}
                            title={delta === null ? undefined : `${delta > 0 ? 'Hausse' : 'Baisse'} de ${Math.abs(delta)} % par rapport à ${sameDay ? `${monthName(prev)} au même jour` : monthName(prev)} (${formatCents(r.prevCents)})`}>
                            {delta === null ? '' : delta === 0 ? '=' : `${delta > 0 ? '↑' : '↓'} ${Math.abs(delta)} %`}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                )
              })}
            </table>
          </div>
        </section>

        <div style={{ flex: '0 0 420px', display: 'flex', flexDirection: 'column', gap: 20, minHeight: 0 }}>
          <section className="panel" style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 16 }}>Répartition du revenu</strong>
              <Info text="Enveloppes par groupe, en part du revenu. Repère : 50 % essentiel, 30 % envies, 20 % épargne." />
            </div>
            <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', gap: 3, background: 'var(--card-2)' }}>
              {s.groups.map((g) => <span key={g.id} style={{ width: `${s.allocated ? (g.envelopeCents / s.allocated) * 100 : 0}%`, background: g.color, borderRadius: 6 }} />)}
            </div>
            {s.groups.map((g) => {
              const pct = s.income ? Math.round((g.envelopeCents / s.income) * 100) : 0
              const off = g.id === 'savings' ? pct < g.target : pct > g.target
              return (
                <div key={g.id} style={{ display: 'grid', gridTemplateColumns: '12px minmax(0, 1fr) auto 48px', alignItems: 'center', gap: 10, fontSize: 13 }}>
                  <span style={{ width: 12, height: 12, borderRadius: 4, background: g.color }} />
                  <span style={{ color: 'var(--ink-2)', fontWeight: 600 }}>{g.label}</span>
                  <strong>{formatCents(g.envelopeCents)}</strong>
                  <span title={`Repère : ${g.target} %`} style={{ textAlign: 'right', fontWeight: 800, color: s.income ? (off ? 'var(--yellow)' : 'var(--green)') : 'var(--muted)' }}>{s.income ? `${pct} %` : '—'}</span>
                </div>
              )
            })}
          </section>

          <section className="panel" style={{ flex: 1, minHeight: 0, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <strong style={{ fontSize: 16 }}>Épargne possible ce mois-ci</strong>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly', gap: 8 }}>
              {([['Revenu du mois', formatCents(s.income), undefined], ['Enveloppes de dépenses', signedCents(-s.expenseEnvelopes), undefined],
                ['Dépassements à ce jour', s.overruns ? signedCents(-s.overruns) : formatCents(0), s.overruns ? 'var(--orange)' : undefined]] as const).map(([l, v, c]) => (
                <div key={l} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: 'var(--ink-2)' }}>{l}</span><strong style={{ color: c }}>{v}</strong></div>
              ))}
              <div style={{ height: 1, background: 'var(--card-3)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <strong style={{ fontSize: 14 }}>Épargne possible</strong>
                <strong style={{ fontSize: 22, color: s.possible >= 0 ? 'var(--green)' : 'var(--orange)' }}>{s.possible < 0 ? signedCents(s.possible) : formatCents(s.possible)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--ink-2)', display: 'flex', alignItems: 'center', gap: 8 }}>Mis de côté ce mois-ci<Info text="Virements nets vers le livret et les placements. Ce ne sont pas des dépenses." /></span>
                <strong style={{ color: 'var(--teal)' }}>{formatCents(saved)}</strong>
              </div>
              {!!tips.length && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--card-3)', paddingTop: 12 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--muted)' }}>Suggestions</span>
                  {tips.map((r) => (
                    <span key={r.category.id} style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                      {r.category.name} : enveloppe {formatCents(r.envelopeCents ?? 0)}, moyenne des 3 derniers mois {formatCents(avgs.get(r.category.id) ?? 0)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  )
}

/** Montant d'enveloppe modifiable en ligne : le texte tapé n'existe que pendant la saisie, puis c'est la valeur du store. */
function EnvelopeInput({ cents, onChange }: { cents?: number; onChange: (c: number | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = cents === undefined ? '' : cents % 100 ? editCents(cents) : String(cents / 100)
  const commit = () => {
    if (draft === null) return
    const c = draft.trim() ? parseAmount(draft) : null
    if (c === null || c >= 0) onChange(c)
    setDraft(null)
  }
  return (
    <div style={{ position: 'relative', width: 112 }}>
      <input className="qin" inputMode="decimal" aria-label="Enveloppe" value={draft ?? shown} style={{ height: 36, textAlign: 'right', paddingRight: 28, fontWeight: 700 }}
        onFocus={(e) => { setDraft(shown); e.currentTarget.select() }} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setDraft(null) }}
        onChange={(e) => { const v = e.target.value.replace(/\s|€/g, ''); if (/^\d*([.,]\d{0,2})?$/.test(v)) setDraft(v) }} />
      <span style={{ position: 'absolute', right: 10, top: 0, height: 36, display: 'flex', alignItems: 'center', color: 'var(--muted)', fontWeight: 700, pointerEvents: 'none' }}>€</span>
    </div>
  )
}
