// Écran Investissement (maquettes Investissement*, ECRANS.md 6) : sélecteur de placement, Portefeuille (courbes valeur /
// versé, lignes détenues, mouvements, retrait net) et Simulation (hypothèses, jamais un conseil).
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react'
import { useStore } from '../data/store'
import { investment } from '../data/capital'
import { addMonths, holdings, investMovements, monthlyPace, simulate, valueSeries } from '../data/invest'
import { editCents, formatCents, parseAmount, signedCents } from '../data/money'
import { isoDay } from '../data/demo'
import type { Account, Data } from '../data/schema'
import { MultiChart, type Curve } from '../Chart'
import { ContextMenu, CountUp, Info, Select, useStored } from '../ui'
import { PriceDialog, TradeDialog } from './InvestDialogs'

const PAIRS: [string, string][] = [['#5FC4B8', '#6FA3D9'], ['#F0A060', '#F0A08A'], ['#C9A0DC', '#B39DDB'], ['#E6C36E', '#E0B07A']]
const SCEN_COLORS = { prudent: '#A9C9EC', median: '#6FA3D9', optimistic: '#5FC4B8', trend: '#E6C36E' }
const pct = (r: number, digits = 1) => `${(r * 100).toFixed(digits).replace('.', ',')} %`
const dm = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`
const monthYear = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })
const short = (label: string) => label.replace(/\..*$/, '').slice(0, 5).toUpperCase()
// Badge d'un titre : son code de cours, sinon les initiales de son nom.
const badge = (a: { ticker?: string; name: string }) => (a.ticker ? short(a.ticker) : a.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 4).toUpperCase())

export default function Invest() {
  const data = useStore((s) => s.data)!
  const today = isoDay(new Date())
  const accounts = data.accounts.filter((a) => a.type === 'investment' && !a.archived)
  const [selId, setSelId] = useStored<string>('inv-account', accounts[0]?.id ?? 'all')
  const [storedTab, setTab] = useStored<'portfolio' | 'simulation'>('inv-tab', 'portfolio')
  const tab = (new URLSearchParams(location.search).get('tab') as typeof storedTab | null) ?? storedTab // ?tab= : captures
  const [dialog, setDialog] = useState<'trade' | 'price' | null>(null)
  const options = [...(accounts.length > 1 ? [{ id: 'all', name: 'Tous les placements' }] : []), ...accounts.map((a) => ({ id: a.id, name: a.name }))]
  const idx = Math.max(0, options.findIndex((o) => o.id === selId))
  const current = options[idx]
  const views = current?.id === 'all' ? accounts : accounts.filter((a) => a.id === current?.id)
  if (!accounts.length) {
    return (<><div className="head"><h1>Investissement</h1></div>
      <div className="panel" style={{ padding: 40, color: 'var(--muted)', fontSize: 14, textAlign: 'center' }}>Aucun placement : ajoutez un compte de type « Placement » dans Comptes.</div></>)
  }
  const move = (k: number) => setSelId(options[(idx + k + options.length) % options.length].id)

  const inv = views.map((a) => investment(data, a, today))
  const value = inv.reduce((t, x) => t + x.valueCents, 0), cash = inv.reduce((t, x) => t + x.cashCents, 0)
  const deposits = inv.reduce((t, x) => t + x.depositsCents, 0), gain = value - deposits
  const assets = data.assets.filter((a) => views.some((v) => v.id === a.accountId))
  const transfers = data.operations.filter((o) => views.some((v) => v.id === o.accountId) && o.kind === 'transfer' && o.amountCents > 0)
  const firstDeposit = transfers.map((o) => o.date).sort()[0]
  const one = assets.length === 1 ? assets[0] : undefined
  const onePrice = one ? data.prices.filter((p) => p.assetId === one.id && p.date <= today).sort((a, b) => a.date.localeCompare(b.date)) : []
  const lastPrice = onePrice.at(-1), prevPrice = onePrice.at(-2)
  const label = current.id === 'all' ? 'Valeur des placements' : `Valeur du ${current.name.split(' ')[0]}`
  const cards = [
    { label, value: formatCents(value), hl: true, tip: `Espèces comprises : ${formatCents(cash)}. Titres au dernier cours connu.` },
    { label: 'Versé', value: formatCents(deposits), tip: firstDeposit ? `${transfers.length} versement${transfers.length > 1 ? 's' : ''} depuis ${monthYear(firstDeposit)}` : 'Aucun versement' },
    { label: 'Plus-value', value: signedCents(gain), color: gain >= 0 ? 'var(--green)' : 'var(--orange)', tip: deposits ? `${gain >= 0 ? '+' : ''}${pct(gain / deposits)} par rapport au versé` : '' },
    one
      ? { label: `Cours ${one.ticker ? short(one.ticker) : one.name}`, value: lastPrice ? `${lastPrice.close.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} €` : '—',
        tip: lastPrice ? `Cours du ${dm(lastPrice.date)}${lastPrice.source === 'manual' ? ' (saisi à la main)' : ''}${prevPrice ? ` · ${lastPrice.close >= prevPrice.close ? '+' : ''}${pct((lastPrice.close - prevPrice.close) / prevPrice.close, 2)} depuis le ${dm(prevPrice.date)}` : ''}` : 'Aucun cours' }
      : { label: 'Lignes', value: `${assets.length} titre${assets.length > 1 ? 's' : ''}`, tip: 'Lignes détenues dans ce placement.' },
  ]

  return (
    <>
      <div className="head">
        <h1>Investissement</h1>
        <div className="month">
          <button type="button" aria-label="Placement précédent" disabled={options.length < 2} onClick={() => move(-1)}><ChevronLeft size={18} /></button>
          <span style={{ minWidth: 220 }}>{current.name}</span>
          <button type="button" aria-label="Placement suivant" disabled={options.length < 2} onClick={() => move(1)}><ChevronRight size={18} /></button>
        </div>
        {options.length > 1 && <div style={{ display: 'flex', gap: 6 }}>{options.map((o, i) => <button key={o.id} type="button" aria-label={o.name} onClick={() => setSelId(o.id)} className={i === idx ? 'dot on' : 'dot'} />)}</div>}
        <span className="grow" />
        <div className="seg">
          <button type="button" className={tab === 'portfolio' ? 'on' : ''} onClick={() => setTab('portfolio')}>Portefeuille</button>
          <button type="button" className={tab === 'simulation' ? 'on' : ''} onClick={() => setTab('simulation')}>Simulation</button>
        </div>
        <button type="button" className="pill" disabled={!assets.length} onClick={() => setDialog('price')}>Ajuster le cours</button>
        <button type="button" className="pill ac" onClick={() => setDialog('trade')}>Nouvel achat</button>
      </div>

      <div className="cards">
        {cards.map((c) => (
          <div key={c.label} className={c.hl ? 'card hl' : 'card'}>
            <div className="lbl">{c.label}{c.tip && <Info text={c.tip} />}</div>
            <strong style={{ color: c.color }}><CountUp text={c.value} /></strong>
          </div>
        ))}
      </div>

      {tab === 'portfolio' ? <Portfolio data={data} views={views} today={today} /> : <Simulation key={views.map((v) => v.id).join('+')} data={data} views={views} today={today} value={value} deposits={deposits} />}
      {dialog === 'trade' && <TradeDialog accounts={views} onClose={() => setDialog(null)} />}
      {dialog === 'price' && <PriceDialog assets={assets} onClose={() => setDialog(null)} />}
    </>
  )
}

function Portfolio({ data, views, today }: { data: Data; views: Account[]; today: string }) {
  const [hidden, setHidden] = useState<string[]>([])
  const start = views.map((a) => a.openedOn ?? a.openingDate).sort()[0]
  const lines = views.flatMap((a) => holdings(data, a, today))
  const multi = views.length > 1 || lines.length > 1
  const series = useMemo(() => views.map((a) => ({ account: a, s: valueSeries(data, a, start, today) })), [data, views, start, today])
  const curves: Curve[] = useMemo(() => {
    const pts = (days: string[], v: number[]) => days.map((d, i) => [d, v[i]] as [string, number])
    if (!multi) {
      const { s } = series[0]
      return [{ name: 'Valeur', color: PAIRS[0][0], points: pts(s.days, s.total) }, { name: 'Versé', color: PAIRS[0][1], points: pts(s.days, s.deposits), dashed: true, step: true }]
    }
    if (views.length > 1) return series.flatMap(({ account, s }, i) => [
      { name: `${account.name} · valeur`, color: PAIRS[i % 4][0], points: pts(s.days, s.total), hidden: hidden.includes(account.id) },
      { name: `${account.name} · versé`, color: PAIRS[i % 4][1], points: pts(s.days, s.deposits), dashed: true, step: true, hidden: hidden.includes(account.id) },
    ])
    const { s } = series[0]
    return lines.flatMap((l, i) => {
      const a = s.perAsset.get(l.asset.id)!
      return [
        { name: `${badge(l.asset)} · valeur`, color: PAIRS[i % 4][0], points: pts(s.days, a.value), hidden: hidden.includes(l.asset.id) },
        { name: `${badge(l.asset)} · versé`, color: PAIRS[i % 4][1], points: pts(s.days, a.invested), dashed: true, step: true, hidden: hidden.includes(l.asset.id) },
      ]
    })
  }, [series, lines, multi, views.length, hidden])
  const cash = views.reduce((t, a) => t + investment(data, a, today).cashCents, 0)
  const moves = views.flatMap((a) => investMovements(data, a)).sort((a, b) => b.date.localeCompare(a.date))
  const inv = views.map((a) => ({ a, x: investment(data, a, today) }))
  const net = inv.reduce((t, { x }) => t + x.valueCents - x.taxCents, 0)
  const gain = inv.reduce((t, { x }) => t + x.gainCents, 0)
  const rates = [...new Set(inv.map(({ x }) => x.taxRate))]
  const toggle = (id: string) => setHidden(hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id])

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 470px', gap: 20, flex: 1, minHeight: 0 }}>
      <section className="panel" style={{ padding: '20px 22px 14px', display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 16 }}>{views.length > 1 ? 'Valeur des placements' : `Valeur du ${views[0].name.split(' ')[0]}`}</strong>
          <Info text="Trait plein : valeur au cours ; pointillés : versé, en marches à chaque versement ou achat. Molette pour zoomer, double-clic pour tout afficher." />
        </div>
        <div style={{ flex: 1, minHeight: 0 }}><MultiChart curves={curves} /></div>
      </section>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minHeight: 0 }}>
        <section className="panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <strong style={{ fontSize: 16 }}>Lignes détenues</strong>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>espèces {formatCents(cash)}</span>
          </div>
          {lines.map((l, i) => {
            const color = PAIRS[i % 4][0]
            const fmt = (n: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
            return (
              <div key={l.asset.id} style={{ display: 'grid', gridTemplateColumns: '44px minmax(0, 1fr) auto 70px 28px', gap: 10, alignItems: 'center', opacity: hidden.includes(l.asset.id) ? 0.45 : 1 }}>
                <span className="badge" style={{ width: 44, height: 36, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, background: `${color}22`, color }}>{badge(l.asset)}</span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                  <strong className="ell" title={l.asset.name} style={{ fontSize: 13 }}>{l.asset.name}</strong>
                  <span className="ell" style={{ fontSize: 12, color: 'var(--muted)' }}>{l.quantity} parts · {fmt(l.avgPrice)} → <b style={{ color: 'var(--ink)' }}>{l.price !== null ? fmt(l.price) : '—'}</b></span>
                  <span className="bar" style={{ minWidth: 0, height: 3 }}><span style={{ width: `${Math.round(l.weight * 100)}%`, background: color }} /></span>
                </span>
                <strong style={{ textAlign: 'right' }}>{formatCents(l.valueCents)}</strong>
                <span style={{ textAlign: 'right', fontSize: 12, fontWeight: 700, color: l.gainCents >= 0 ? 'var(--green)' : 'var(--orange)' }}>
                  {signedCents(l.gainCents)}<br />{l.investedCents ? `${l.gainCents >= 0 ? '+' : ''}${pct(l.gainCents / l.investedCents)}` : ''}
                </span>
                {multi ? <button type="button" className="link" aria-label={hidden.includes(l.asset.id) ? 'Afficher ses courbes' : 'Masquer ses courbes'} onClick={() => toggle(l.asset.id)}>{hidden.includes(l.asset.id) ? <EyeOff size={16} /> : <Eye size={16} />}</button> : <span />}
              </div>
            )
          })}
          {!lines.length && <span style={{ fontSize: 13, color: 'var(--muted)' }}>Aucun titre : « Nouvel achat » pour en enregistrer un.</span>}
        </section>

        <section className="panel" style={{ flex: 1, minHeight: 0, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ fontSize: 16 }}>Mouvements</strong>
          <div className="scroll" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {moves.map((m, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '44px 86px minmax(0, 1fr) auto', gap: 10, alignItems: 'center', height: 40, fontSize: 13, borderTop: i ? '1px solid var(--line)' : undefined }}>
                <span style={{ color: 'var(--muted)', fontWeight: 700 }}>{dm(m.date)}</span>
                <span className="chip" style={{ justifySelf: 'start', background: m.kind === 'Achat' || m.kind === 'Vente' ? 'rgba(95,196,184,.14)' : 'var(--accent-bg)', color: m.kind === 'Achat' || m.kind === 'Vente' ? 'var(--teal)' : 'var(--accent-soft)' }}>{m.kind}</span>
                <span className="ell" style={{ color: 'var(--ink-2)' }} title={m.detail}>{m.detail}</span>
                <strong style={{ color: m.amountCents > 0 ? 'var(--green)' : undefined, whiteSpace: 'nowrap' }}>{signedCents(m.amountCents)}</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="panel" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
              Si je retire aujourd’hui
              <Info text={`Impôt de ${rates.map((r) => pct(r)).join(' / ')} sur ${formatCents(Math.max(0, gain))} de gain : ${rates.includes(data.settings.tax.peaSocialRate) ? 'prélèvements sociaux seuls, plan de plus de 5 ans' : 'avant 5 ans, impôt sur le revenu et prélèvements sociaux'}. Taux dans Paramètres.`} />
            </span>
          </span>
          <strong style={{ fontSize: 24 }}>{formatCents(net)}</strong>
        </section>
      </div>
    </div>
  )
}

type Scen = 'prudent' | 'median' | 'optimistic' | 'trend'
function Simulation({ data, views, today, value, deposits }: { data: Data; views: Account[]; today: string; value: number; deposits: number }) {
  const update = useStore((s) => s.update)
  const key = views.map((v) => v.id).join('+')
  const assets = data.assets.filter((a) => views.some((v) => v.id === a.accountId))
  const [lineId, setLineId] = useStored<string>(`inv-line-${key}`, '')
  const line = assets.find((a) => a.id === lineId)
  const pace = views.reduce((t, a) => t + monthlyPace(data, a, today), 0)
  const target = (line ? [line] : assets).reduce((t, a) => t + (a.monthlyTargetCents ?? 0), 0)
  const [monthly, setMonthly] = useState(editCents(target || pace))
  const [years, setYears] = useStored<1 | 5 | 15>('inv-years', 5)
  const [net, setNet] = useStored('inv-net', false)
  const [off, setOff] = useStored<Scen[]>('inv-off', [])
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)

  // Base : la ligne choisie (valeur et investi du titre) ou tout le placement (espèces comprises, versements).
  const pos = line ? holdings(data, views.find((v) => v.id === line.accountId)!, today).find((h) => h.asset.id === line.id) : undefined
  const startValue = line ? pos?.valueCents ?? 0 : value
  const startInvested = line ? pos?.investedCents ?? 0 : deposits
  const indexOf = (line ?? assets[0])?.indexId
  const index = data.settings.indices.find((x) => x.id === indexOf)
  const sc = data.settings.simulation.scenarios
  const scenarios: { id: Scen; name: string; rate: number | null; color: string }[] = [
    { id: 'prudent', name: 'Prudent', rate: sc.prudent, color: SCEN_COLORS.prudent },
    { id: 'median', name: 'Médian', rate: sc.median, color: SCEN_COLORS.median },
    { id: 'optimistic', name: 'Optimiste', rate: sc.optimistic, color: SCEN_COLORS.optimistic },
    { id: 'trend', name: `Tendance ${index?.name ?? ''}`.trim(), rate: index?.cache?.annualReturn ?? null, color: SCEN_COLORS.trend },
  ]
  const openedOn = views.map((v) => v.openedOn).filter(Boolean).sort()[0]
  const months = years * 12
  const monthlyCents = parseAmount(monthly) ?? 0
  const { socialRate, incomeRate } = { socialRate: data.settings.tax.peaSocialRate, incomeRate: data.settings.tax.pfuIncomeRate }
  const start = `${today.slice(0, 7)}-01`
  const run = (m: number, rate: number) => simulate({ startDate: start, startValueCents: startValue, startInvestedCents: startInvested, monthlyCents: m, rate, months, openedOn, socialRate, incomeRate })
  const active = scenarios.filter((s) => s.rate !== null && !off.includes(s.id))
  const curves = (m: number): Curve[] => [
    ...active.map((s) => ({ name: s.name, color: s.color, points: run(m, s.rate!).map((p) => [p.date, net ? p.netCents : p.valueCents] as [string, number]) })),
    { name: 'Versé', color: '#939CA8', dashed: true, points: run(m, 0).map((p) => [p.date, p.investedCents] as [string, number]) },
  ]
  const fiveYears = openedOn ? `${Number(openedOn.slice(0, 4)) + 5}${openedOn.slice(4)}` : undefined
  const mark = fiveYears ? { date: fiveYears, label: '5 ans du PEA' } : undefined
  const end = addMonths(start, months)
  const endRate = fiveYears && end >= fiveYears ? socialRate : socialRate + incomeRate
  const chooseIndex = (id: string) => update((d) => ({ ...d, assets: d.assets.map((a) => ((line ? a.id === line.id : assets.some((x) => x.id === a.id)) ? { ...a, indexId: id } : a)) }))

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 440px', gap: 20, flex: 1, minHeight: 0 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="selw" style={{ gap: 10, paddingRight: 6 }}>
            Versement mensuel
            <span style={{ position: 'relative', width: 96 }}>
              <input className="qin" inputMode="decimal" aria-label="Versement mensuel" value={monthly} style={{ height: 32, textAlign: 'right', paddingRight: 24, fontWeight: 800 }}
                onChange={(e) => { const v = e.target.value.replace(/\s|€/g, ''); if (/^\d*([.,]\d{0,2})?$/.test(v)) setMonthly(v) }} />
              <span style={{ position: 'absolute', right: 8, top: 0, height: 32, display: 'flex', alignItems: 'center', color: 'var(--muted)', fontWeight: 800 }}>€</span>
            </span>
          </div>
          {target > 0 && <button type="button" className="pt" style={{ height: 36 }} onClick={() => setMonthly(editCents(target))}>Objectif : {formatCents(target)}/mois</button>}
          <button type="button" className="pill soft" style={{ height: 36, fontSize: 13 }} onClick={() => setMonthly(editCents(pace))}>Rythme actuel : {formatCents(pace)}/mois</button>
          {assets.length > 1 && (
            <Select ariaLabel="Ligne" className={line ? 'selw on' : 'selw'} value={lineId} onChange={setLineId}
              options={[{ value: '', label: 'Toutes les lignes' }, ...assets.map((a) => ({ value: a.id, label: a.name }))]} />
          )}
          <span className="grow" />
          <div className="seg">{([1, 5, 15] as const).map((y) => <button key={y} type="button" className={years === y ? 'on' : ''} onClick={() => setYears(y)}>{y} an{y > 1 ? 's' : ''}</button>)}</div>
          <div className="seg"><button type="button" className={!net ? 'on' : ''} onClick={() => setNet(false)}>Brut</button><button type="button" className={net ? 'on' : ''} onClick={() => setNet(true)}>Net d’impôt</button></div>
        </div>
        <section className="panel" style={{ flex: 1, minHeight: 0, padding: '18px 22px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><strong style={{ fontSize: 15 }}>Sans nouveau versement</strong>
            <Info text={`Les ${formatCents(startValue)} actuels, aux rendements des scénarios. Hypothèses, pas une prévision ni un conseil.`} /></div>
          <div style={{ flex: 1, minHeight: 0 }}><MultiChart curves={curves(0)} mark={mark} zoom={false} /></div>
        </section>
        <section className="panel" style={{ flex: 1, minHeight: 0, padding: '18px 22px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><strong style={{ fontSize: 15 }}>Avec {formatCents(monthlyCents)} par mois</strong>
            <Info text="Versement ajouté chaque mois. Pointillés : total versé. Le net tient compte de la règle des 5 ans du PEA (saut à cette date)." /></div>
          <div style={{ flex: 1, minHeight: 0 }}><MultiChart curves={curves(monthlyCents)} mark={mark} zoom={false} /></div>
        </section>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minHeight: 0 }}>
        <section className="panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><strong style={{ fontSize: 16 }}>Scénarios</strong>
            <Info text="Rendements annuels supposés (modifiables dans Paramètres). Tendance : rendement moyen réel de l’indice sur 10 ans, calculé à partir de ses cours ; clic droit pour changer d’indice. Performances passées, pas une promesse." /></div>
          {scenarios.map((s) => (
            <label key={s.id} className="scen" onContextMenu={(e) => { if (s.id === 'trend') { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }) } }}
              title={s.id === 'trend' && index?.cache ? `Sur ${index.cache.from} → ${index.cache.to} · ${index.ticker ?? ''} · Yahoo Finance` : undefined}>
              <input type="checkbox" checked={!off.includes(s.id) && s.rate !== null} disabled={s.rate === null} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== s.id) : [...off, s.id])} />
              <span style={{ width: 12, height: 12, borderRadius: 4, background: s.color }} />
              <strong className="ell grow">{s.name || 'Tendance'}</strong>
              <span style={{ color: 'var(--muted)' }}>{s.rate === null ? (index ? 'pas encore de données' : 'aucun indice') : `${pct(s.rate)} / an`}</span>
            </label>
          ))}
        </section>
        <section className="panel" style={{ flex: 1, minHeight: 0, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <strong style={{ fontSize: 16 }}>En {monthYear(end)}</strong><span style={{ fontSize: 12, color: 'var(--muted)' }}>avec versements</span>
          </div>
          <table className="t" style={{ fontSize: 13 }}>
            <thead><tr><th className="grow" style={{ textAlign: 'left', cursor: 'default' }} /><th className="fit" style={{ textAlign: 'right', cursor: 'default' }}>Valeur</th><th className="fit" style={{ textAlign: 'right', cursor: 'default' }}>Gain</th><th className="fit" style={{ textAlign: 'right', cursor: 'default' }}>Net</th></tr></thead>
            <tbody>{active.map((s) => {
              const p = run(monthlyCents, s.rate!).at(-1)!
              return (
                <tr key={s.id}>
                  <td className="grow"><span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color }} /><span className="ell">{s.name}</span></span></td>
                  <td className="fit" style={{ textAlign: 'right', fontWeight: 800 }}>{formatCents(p.valueCents)}</td>
                  <td className="fit" style={{ textAlign: 'right', color: 'var(--green)' }}>{signedCents(p.valueCents - p.investedCents)}</td>
                  <td className="fit" style={{ textAlign: 'right', fontWeight: 800 }}>{formatCents(p.netCents)}</td>
                </tr>
              )
            })}</tbody>
          </table>
          <span className="grow" />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: 'var(--muted)' }}>Total versé</span><strong>{formatCents(run(monthlyCents, 0).at(-1)!.investedCents)}</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: 'var(--muted)' }}>Impôt sur les gains</span><strong>{pct(endRate)} ({endRate === socialRate ? 'PEA de plus de 5 ans' : 'PEA de moins de 5 ans'})</strong></div>
        </section>
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={data.settings.indices.map((x) => ({
        label: `${x.id === indexOf ? '✓ ' : ''}${x.name} · ${x.cache ? `${pct(x.cache.annualReturn)} / an · données ${x.cache.from.slice(0, 4)} → ${x.cache.to.slice(0, 4)}` : 'pas encore de données'}`,
        onClick: () => chooseIndex(x.id),
      }))} />}
    </div>
  )
}
