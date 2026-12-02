// Écran Capital (maquette Capital, ECRANS.md 7) : rien ne s'y saisit. Capital réel / théorique, évolution et épargne par mois
// (zoom synchronisé), cascade du réel au théorique, répartition par compte (clic = écran Comptes ou Investissement).
import { useMemo } from 'react'
import { useStore } from '../data/store'
import { balance, capital, capitalSeries, investment } from '../data/capital'
import { monthStats } from '../data/ops'
import { formatCents, signedCents } from '../data/money'
import { isoDay } from '../data/demo'
import { useNav } from '../nav'
import { CapitalCharts } from '../Chart'
import { CountUp, Info, MONTH_NAMES, shiftMonth } from '../ui'
import { TYPES } from './Accounts'

const plus = (c: number) => (c >= 0 ? `+ ${formatCents(c)}` : signedCents(c))
const dot = (color: string, square = false) => <span style={{ width: 10, height: square ? 10 : 2, borderRadius: square ? 3 : 1, background: color, display: 'inline-block' }} />

export default function Capital() {
  const data = useStore((s) => s.data)!
  const { go } = useNav()
  const today = isoDay(new Date())
  const month = today.slice(0, 7)
  const monthName = MONTH_NAMES[Number(month.slice(5)) - 1].toLowerCase()
  const endPrev = isoDay(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 0))

  const cap = useMemo(() => capital(data, today), [data, today])
  const before = useMemo(() => capital(data, endPrev), [data, endPrev])
  const start = useMemo(() => [...data.accounts.map((a) => a.openingDate), ...data.operations.map((o) => o.date)].sort()[0] ?? today, [data, today])
  const series = useMemo(() => capitalSeries(data, start, today), [data, start, today])
  const months = useMemo(() => {
    const out: [string, number][] = []
    for (let m = start.slice(0, 7); m <= month; m = shiftMonth(m, 1)) out.push([m, monthStats(data, m).savingCents])
    return out
  }, [data, start, month])

  const year = month.slice(0, 4)
  const savedYear = months.filter(([m]) => m.startsWith(year)).reduce((t, [, v]) => t + v, 0)
  const savedMonth = months.at(-1)?.[1] ?? 0
  const deduct = data.settings.tax.deductFromTheoretical
  const invAccounts = data.accounts.filter((a) => a.type === 'investment' && !a.archived && a.openingDate <= today).map((a) => investment(data, a, today))
  const gains = invAccounts.reduce((t, i) => t + Math.max(0, i.gainCents), 0)
  const taxAll = invAccounts.reduce((t, i) => t + i.taxCents, 0)

  const cards = [
    { label: 'Capital réel', value: formatCents(cap.realCents), color: 'var(--accent)', tip: `Comptes courants, carte à débit différé (en-cours déduit) et épargne disponible. ${plus(cap.realCents - before.realCents)} sur ${monthName}.` },
    { label: 'Capital théorique', value: formatCents(cap.theoreticalCents), hl: true, tip: `Capital réel + placements${deduct ? ' nets d’impôts' : ''} + parts sociales + ce qu’on me doit − ce que je dois. ${plus(cap.theoreticalCents - before.theoreticalCents)} sur ${monthName}.` },
    { label: 'Impôts si je vendais', value: formatCents(taxAll), tip: `${gains ? `${(Math.round((taxAll / gains) * 1000) / 10).toLocaleString('fr-FR')} % des gains latents (${formatCents(gains)}).` : 'Aucun gain latent.'}${deduct ? '' : ' Non déduits du capital théorique (Paramètres).'}` },
    { label: `Épargné en ${year}`, value: plus(savedYear), color: savedYear >= 0 ? 'var(--green)' : 'var(--orange)', tip: `Revenus − dépenses de chaque mois de ${year}, virements exclus. ${MONTH_NAMES[Number(month.slice(5)) - 1]} : ${plus(savedMonth)}.` },
  ]

  // Cascade : chaque ligne est un segment [début, fin] sur l'échelle commune.
  const steps: { label: string; delta: number; color: string; total?: boolean }[] = [
    { label: 'Capital réel', delta: cap.realCents, color: 'var(--accent)', total: true },
    { label: 'Placements', delta: cap.investmentsCents, color: 'var(--teal)' },
    { label: 'Impôts si je vendais', delta: -cap.taxCents, color: 'var(--muted)' },
    { label: 'Parts sociales', delta: cap.sharesCents, color: 'var(--yellow)' },
    { label: 'On me doit', delta: cap.owedToMeCents, color: 'var(--green)' },
    { label: 'Je dois', delta: -cap.iOweCents, color: 'var(--orange)' },
  ]
  const rows = [...steps.map((s, i) => { const from = steps.slice(0, i).reduce((t, x) => t + x.delta, 0); return { ...s, from, to: from + s.delta } }),
    { label: 'Capital théorique', delta: cap.theoreticalCents, color: '#4F7FAF', total: true, from: 0, to: cap.theoreticalCents }]
  const lo = Math.min(0, ...rows.map((r) => Math.min(r.from, r.to))), hi = Math.max(1, ...rows.map((r) => Math.max(r.from, r.to)))
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100

  // Où est mon argent : comptes qui comptent dans le capital (hors Tricount et prêts, vus dans Dettes).
  const where = data.accounts.filter((a) => !a.archived && a.openingDate <= today && a.type !== 'shared' && a.type !== 'debt')
    .map((a) => ({ a, cents: a.type === 'investment' ? investment(data, a, today).valueCents : balance(data, a.id, today) }))
    .sort((x, y) => y.cents - x.cents)
  const positive = where.reduce((t, w) => t + Math.max(0, w.cents), 0)
  const open = (id: string, type: string) => {
    if (type === 'investment') { localStorage.setItem('fin-inv-account', JSON.stringify(id)); localStorage.setItem('fin-inv-tab', JSON.stringify('portfolio')); go('investissement') } else go('comptes')
  }

  return (
    <>
      <div className="head"><h1>Capital</h1></div>

      <div className="cards">
        {cards.map((c) => (
          <div key={c.label} className={c.hl ? 'card hl' : 'card'}>
            <div className="lbl">{c.label}<Info text={c.tip} /></div>
            <strong style={{ color: c.color }}><CountUp text={c.value} /></strong>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 480px', gap: 20, flex: 1, minHeight: 0 }}>
        <div style={{ display: 'grid', gridTemplateRows: '3fr 2fr', gap: 16, minHeight: 0 }}>
          <CapitalCharts {...series} months={months} heads={[
            <>
              <strong style={{ fontSize: 16 }}>Évolution</strong>
              <Info text="Molette pour zoomer (les deux graphes ensemble), double-clic pour tout afficher. L’écart en vert : placements, parts sociales et créances, moins les dettes." />
              <span className="grow" />
              <Legend items={[['Capital théorique' + (deduct ? ' (net d’impôts)' : ''), 'var(--teal)', false], ['Capital réel', 'var(--accent)', false]]} />
            </>,
            <>
              <strong style={{ fontSize: 16 }}>Épargne par mois</strong>
              <Info text="Revenus − dépenses du mois (virements exclus) ; la ligne blanche cumule depuis le début, sur sa propre échelle à droite." />
              <span className="grow" />
              <Legend items={[['Épargné', 'var(--green)', true], ['Dépensé en plus', 'var(--orange)', true], ['Cumul', 'var(--ink)', false]]} />
            </>,
          ]} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 }}>
          <section className="panel" style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong style={{ fontSize: 16, marginBottom: 8 }}>Du réel au théorique</strong>
            {rows.map((r) => (
              <div key={r.label} style={{ display: 'grid', gridTemplateColumns: '150px minmax(0, 1fr) 110px', alignItems: 'center', gap: 12, height: 34, fontSize: 13, fontWeight: r.total ? 800 : 500 }}>
                <span>{r.label}</span>
                <div style={{ position: 'relative', height: 14 }}>
                  <span className="barx" style={{ position: 'absolute', left: `${pct(Math.min(r.from, r.to))}%`, width: `max(2px, ${pct(Math.max(r.from, r.to)) - pct(Math.min(r.from, r.to))}%)`, top: 0, bottom: 0, borderRadius: 4, background: r.color }} />
                </div>
                <strong style={{ textAlign: 'right', whiteSpace: 'nowrap', color: r.total ? undefined : r.delta > 0 ? 'var(--green)' : r.delta < 0 ? 'var(--orange)' : 'var(--muted)' }}>
                  {r.total ? formatCents(r.delta) : plus(r.delta)}
                </strong>
              </div>
            ))}
          </section>

          <section className="panel" style={{ padding: '20px 22px', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <strong style={{ fontSize: 16 }}>Où est mon argent</strong>
            <div className="barx" style={{ display: 'flex', height: 10, gap: 2, borderRadius: 5, overflow: 'hidden' }}>
              {where.filter((w) => w.cents > 0).map((w) => <span key={w.a.id} title={w.a.name} style={{ flex: w.cents, background: TYPES[w.a.type].color }} />)}
            </div>
            <div className="scroll" style={{ display: 'flex', flexDirection: 'column' }}>
              {where.map(({ a, cents }) => (
                <button key={a.id} type="button" className="mi" onClick={() => open(a.id, a.type)}
                  style={{ display: 'grid', gridTemplateColumns: '10px minmax(0, 1fr) 50px 110px', alignItems: 'center', gap: 10, height: 40, borderBottom: '1px solid var(--line)', borderRadius: 0 }}>
                  {dot(TYPES[a.type].color, true)}
                  <span className="ell" style={{ textAlign: 'left' }}>{`${a.name}${a.mask ? ` ···${a.mask}` : ''}${a.type === 'card_deferred' ? ' (en-cours)' : ''}`}</span>
                  <span style={{ textAlign: 'right', fontSize: 12, color: 'var(--muted)' }}>{cents > 0 && positive ? `${Math.round((cents / positive) * 100)} %` : ''}</span>
                  <strong style={{ textAlign: 'right', whiteSpace: 'nowrap', color: cents < 0 ? 'var(--orange)' : undefined }}>{cents < 0 ? signedCents(cents) : formatCents(cents)}</strong>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  )
}

function Legend({ items }: { items: [string, string, boolean][] }) {
  return <span style={{ display: 'flex', gap: 16, fontSize: 12, fontWeight: 700, color: 'var(--ink-2)' }}>
    {items.map(([label, color, square]) => <span key={label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{dot(color, square)}{label}</span>)}
  </span>
}
