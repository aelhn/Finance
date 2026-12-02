// Écran Entreprise (maquettes Entreprise, EntrepriseFactures, EntrepriseUrssaf ; ECRANS.md 5) : CA déclaré, prochaine
// échéance Urssaf, ventes / factures / historique Urssaf, ventes par canal. Une vente non déclarée reste hors CA.
import { useMemo, useState } from 'react'
import { useStore } from '../data/store'
import { channelsOf, monthLabel, monthlyRevenue, payUrssaf, rateAt, revenue, unpayUrssaf, urssafRows } from '../data/business'
import { editCents, formatCents, parseAmount } from '../data/money'
import { isoDay } from '../data/demo'
import type { Sale } from '../data/schema'
import { MonthBars } from '../Chart'
import { ContextMenu, CountUp, Info, YearPicker, useStored } from '../ui'
import { InvoiceDialog, SaleDialog, UrssafDialog } from './BusinessDialogs'
import { isTransit } from './Accounts'

const CHANNEL_COLORS = ['#6E7BF2', '#E6C36E', '#C9A0DC', '#5FC4B8', '#F0A08A', '#A9C9EC']
const DECLARED: Record<Sale['declared'], [string, string]> = { yes: ['Oui', 'var(--green)'], no: ['Non', 'var(--orange)'], unsure: ['À vérifier', 'var(--yellow)'] }
const NEXT: Record<Sale['declared'], Sale['declared']> = { yes: 'no', no: 'unsure', unsure: 'yes' }
const short = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(day.slice(0, 4) !== String(new Date().getFullYear()) ? { year: 'numeric' } : {}) })
const long = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

export default function Business() {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const today = isoDay(new Date())
  const [year, setYear] = useState(new Date().getFullYear())
  const [tab, setTab] = useStored<'sales' | 'invoices' | 'urssaf'>('biz-tab', 'sales')
  const [menu, setMenu] = useState<{ x: number; y: number; sale: Sale } | null>(null)
  const [paidMenu, setPaidMenu] = useState<{ x: number; y: number; key: string; id: string } | null>(null)
  type Dialog = { kind: 'sale'; id?: string } | { kind: 'invoice'; saleId?: string } | { kind: 'urssaf'; key: string }
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const y = String(year)
  const months = useMemo(() => monthlyRevenue(data, today), [data, today])
  const inYear = months.filter(([m]) => m.startsWith(y))
  const best = inYear.reduce<[string, number] | null>((b, m) => (!b || m[1] > b[1] ? m : b), null)
  const thisMonth = y === today.slice(0, 4) ? today.slice(0, 7) : `${y}-12`
  const monthCents = months.find(([m]) => m === thisMonth)?.[1] ?? 0
  const prevKey = (() => { const [yy, mm] = thisMonth.split('-').map(Number); return mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, '0')}` })()
  const prevCents = months.find(([m]) => m === prevKey)?.[1] ?? 0
  const rows = useMemo(() => urssafRows(data, today), [data, today])
  const paidYear = data.urssafPeriods.filter((p) => p.paidOn?.startsWith(y)).reduce((t, p) => t + (p.paidCents ?? 0), 0)
  // Échéance affichée : une période échue non payée, sinon la période en cours (payée ou non).
  const next = rows.find((r) => r.status === 'late' || r.status === 'due') ?? rows.find((r) => r.period.end >= today)
  const ch = channelsOf(data, y)
  const sales = data.sales.filter((s) => s.date.startsWith(y)).sort((a, b) => b.date.localeCompare(a.date))
  const invoices = data.invoices.filter((i) => i.date.startsWith(y)).sort((a, b) => b.date.localeCompare(a.date))
  const open = (file: string) => window.finance?.openPiece(file)
  const bestAll = months.reduce((b, m) => (m[1] > b ? m[1] : b), 0)
  const bars = months.map(([m, cents]) => ({ label: monthLabel(m), cents, strong: m === today.slice(0, 7), color: m === today.slice(0, 7) ? '#6FA3D9' : cents === bestAll && cents > 0 ? '#7FCB9A' : '#2E4D70' }))

  const removeSale = (s: Sale) => {
    const op = data.operations.find((o) => o.saleId === s.id)
    if (!window.confirm(`Supprimer la vente « ${s.label} » ?`)) return
    const withOp = op && window.confirm('Supprimer aussi le revenu lié dans Opérations ?')
    update((d) => ({ ...d, sales: d.sales.filter((x) => x.id !== s.id), operations: d.operations.filter((o) => !(withOp && o.id === op!.id)).map((o) => (o.saleId === s.id ? (({ saleId: _s, ...rest }) => { void _s; return rest })(o) : o)) }))
  }
  const cards = [
    { label: `CA déclaré ${y}`, value: formatCents(revenue(data, `${y}-01-01`, `${y}-12-31`)), color: 'var(--green)', tip: `${inYear.filter(([, c]) => c > 0).length} mois avec des ventes déclarées. Les ventes non déclarées n’y entrent pas.` },
    { label: y === today.slice(0, 4) ? 'Ce mois-ci' : 'Décembre', value: formatCents(monthCents), tip: prevCents ? `${monthCents >= prevCents ? '↑' : '↓'} ${Math.abs(Math.round(((monthCents - prevCents) / prevCents) * 100))} % par rapport au mois précédent (${formatCents(prevCents)})` : 'Pas de vente le mois précédent.' },
    { label: 'Meilleur mois', value: best && best[1] ? formatCents(best[1]) : '—', tip: best && best[1] ? monthLabel(best[0]) : `Aucune vente déclarée en ${y}.` },
    { label: 'Versé à l’Urssaf', value: formatCents(paidYear), color: 'var(--orange)', hl: true, tip: `Paiements enregistrés en ${y}.` },
  ]

  return (
    <>
      <div className="head">
        <h1>Entreprise</h1>
        <YearPicker year={year} onChange={setYear} />
        <span className="grow" />
        <button type="button" className="pill" onClick={() => setDialog({ kind: 'invoice' })}>Ajouter une facture</button>
        <button type="button" className="pill ac" onClick={() => setDialog({ kind: 'sale' })}>Nouvelle vente</button>
      </div>

      <div className="cards">
        {cards.map((c) => (
          <div key={c.label} className={c.hl ? 'card hl' : 'card'}>
            <div className="lbl">{c.label}<Info text={c.tip} /></div>
            <strong style={{ color: c.color }}><CountUp text={c.value} /></strong>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 420px', gridTemplateRows: '300px minmax(0, 1fr)', gap: 20, flex: 1, minHeight: 0 }}>
        <section className="panel" style={{ padding: '20px 22px 14px', display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <strong style={{ fontSize: 16 }}>Chiffre d’affaires par mois</strong>
            <Info text="Ventes déclarées, depuis le premier mois de vente. Molette pour zoomer, double-clic pour tout afficher. Bleu : ce mois-ci ; vert : le meilleur mois." />
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>{bars.length ? <MonthBars bars={bars} /> : <span style={{ color: 'var(--muted)', fontSize: 14 }}>Aucune vente</span>}</div>
        </section>

        <UrssafCard key={`${next?.period.key}-${next?.paidCents}`} row={next} onDetail={(key) => setDialog({ kind: 'urssaf', key })} />

        <section className="panel" style={{ padding: '16px 18px 8px', display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
          <div className="seg" style={{ background: 'var(--card-2)', alignSelf: 'flex-start' }}>
            {([['sales', 'Ventes'], ['invoices', 'Factures'], ['urssaf', 'Urssaf']] as const).map(([k, l]) => <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
          </div>
          <div className="scroll">
            {tab === 'sales' && (
              <table className="t">
                <thead><tr>{['Date', 'Montant', 'Libellé', 'Canal', 'Déclarée', 'Facture'].map((h, i) => <th key={h} className={i === 2 ? 'grow' : 'fit'} style={{ textAlign: i === 2 ? 'left' : i === 1 ? 'right' : 'center', cursor: 'default' }}>{h}</th>)}</tr></thead>
                <tbody>{sales.map((s, i) => {
                  const inv = data.invoices.find((x) => x.id === s.invoiceId)
                  const [dl, dc] = DECLARED[s.declared]
                  const color = CHANNEL_COLORS[Math.max(0, data.settings.channels.indexOf(s.channel)) % CHANNEL_COLORS.length]
                  return (
                    <tr key={s.id} className="in" style={{ animationDelay: `${Math.min(i, 12) * 0.025}s` }} onDoubleClick={() => setDialog({ kind: 'sale', id: s.id })}
                      onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, sale: s }) }}>
                      <td className="fit" style={{ textAlign: 'center', fontSize: 13 }}>{short(s.date)}</td>
                      <td className="fit" style={{ textAlign: 'right', fontWeight: 800, color: s.declared === 'yes' ? 'var(--green)' : 'var(--ink-2)' }}>+ {formatCents(s.amountCents)}</td>
                      <td className="grow"><span className="ell" title={s.note ? `${s.label} · ${s.note}` : s.label} style={{ fontWeight: 700, display: 'block' }}>{s.label}</span></td>
                      <td className="fit" style={{ textAlign: 'center' }}><span className="chip" style={{ background: `${color}26`, color }}>{s.channel}</span></td>
                      <td className="fit" style={{ textAlign: 'center' }}>
                        <button type="button" className="chip" title="Changer" style={{ border: 0, cursor: 'pointer', background: `color-mix(in srgb, ${dc} 15%, transparent)`, color: dc }}
                          onClick={() => update((d) => ({ ...d, sales: d.sales.map((x) => (x.id === s.id ? { ...x, declared: NEXT[s.declared] } : x)) }))}>{dl}</button>
                      </td>
                      <td className="fit" style={{ textAlign: 'center' }}>
                        {inv ? <button type="button" className="link" style={{ color: 'var(--accent-soft)' }} disabled={!window.finance} onClick={() => open(inv.file)}>{inv.file}</button>
                          : <button type="button" className="link" onClick={() => setDialog({ kind: 'invoice', saleId: s.id })}>Ajouter…</button>}
                      </td>
                    </tr>
                  )
                })}</tbody>
              </table>
            )}
            {tab === 'invoices' && (
              <table className="t">
                <thead><tr>{['Date', 'Numéro', 'Client', 'Montant', 'Fichier'].map((h, i) => <th key={h} className={i === 2 ? 'grow' : 'fit'} style={{ textAlign: i === 2 ? 'left' : i === 3 ? 'right' : 'center', cursor: 'default' }}>{h}</th>)}</tr></thead>
                <tbody>{invoices.map((inv) => (
                  <tr key={inv.id} className="in" onDoubleClick={() => open(inv.file)}>
                    <td className="fit" style={{ textAlign: 'center', fontSize: 13 }}>{short(inv.date)}</td>
                    <td className="fit" style={{ textAlign: 'center', fontWeight: 700 }}>{inv.number}</td>
                    <td className="grow"><span className="ell" style={{ display: 'block' }}>{inv.client ?? '—'}</span></td>
                    <td className="fit" style={{ textAlign: 'right', fontWeight: 800 }}>{formatCents(inv.amountCents)}</td>
                    <td className="fit" style={{ textAlign: 'center' }}><button type="button" className="link" style={{ color: 'var(--accent-soft)' }} disabled={!window.finance} onClick={() => open(inv.file)}>{inv.file}</button></td>
                  </tr>
                ))}</tbody>
              </table>
            )}
            {tab === 'urssaf' && (
              <table className="t">
                <thead><tr>{['Période', 'CA déclaré', 'Estimé', 'Payé', 'Échéance', 'Statut'].map((h, i) => <th key={h} className={i === 0 ? 'grow' : 'fit'} style={{ textAlign: i === 0 ? 'left' : i === 5 ? 'center' : 'right', cursor: 'default' }}>{h}</th>)}</tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={r.period.key} className="in" onDoubleClick={() => r.status === 'paid' && setDialog({ kind: 'urssaf', key: r.period.key })}
                    onContextMenu={(e) => { e.preventDefault(); if (r.status === 'paid' && r.id) setPaidMenu({ x: e.clientX, y: e.clientY, key: r.period.key, id: r.id }) }}>
                    <td className="grow" style={{ fontWeight: 700 }}>{r.period.label}{r.status === 'current' ? ' (en cours)' : ''}</td>
                    <td className="fit" style={{ textAlign: 'right' }}>{formatCents(r.revenueCents)}</td>
                    <td className="fit" style={{ textAlign: 'right', color: 'var(--muted)' }} title={r.status === 'paid' ? `Taux réel du paiement : ${(r.rate * 100).toFixed(1).replace('.', ',')} %` : `Au taux de ${(r.rate * 100).toFixed(1).replace('.', ',')} %`}>{formatCents(r.estimatedCents)}</td>
                    <td className="fit" style={{ textAlign: 'right', fontWeight: 800 }}>{r.paidCents !== undefined ? formatCents(r.paidCents) : '—'}</td>
                    <td className="fit" style={{ textAlign: 'right', fontSize: 13 }}>{long(r.period.dueDate)}</td>
                    <td className="fit" style={{ textAlign: 'center' }}>
                      {r.status === 'late' || r.status === 'due' || r.status === 'current'
                        ? <button type="button" className="pt" style={r.status === 'late' ? { color: 'var(--orange)', boxShadow: 'inset 0 0 0 1px var(--orange)', background: 'var(--danger-bg)' } : undefined} onClick={() => setDialog({ kind: 'urssaf', key: r.period.key })}>{r.status === 'late' ? 'En retard · payer' : 'Payer'}</button>
                        : r.status === 'paid'
                          ? <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                            <span className="chip" style={{ background: 'var(--card-2)', color: 'var(--green)' }}>Payé</span>
                            <button type="button" className="pt" onClick={() => setDialog({ kind: 'urssaf', key: r.period.key })}>Modifier</button>
                          </span>
                          : <span className="chip" style={{ background: 'var(--card-2)', color: 'var(--ink-2)' }}>Rien à payer</span>}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            )}
            {((tab === 'sales' && !sales.length) || (tab === 'invoices' && !invoices.length) || (tab === 'urssaf' && !rows.length)) && <div style={{ textAlign: 'center', color: 'var(--muted)', padding: 40, fontSize: 14 }}>Rien en {y}</div>}
          </div>
        </section>

        <section className="panel" style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
          <strong style={{ fontSize: 16 }}>Ventes par canal · {y}</strong>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly', gap: 14 }}>
            <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', gap: 3, background: 'var(--card-2)' }}>
              {ch.channels.map((c) => <span key={c.channel} style={{ width: `${c.pct}%`, background: CHANNEL_COLORS[Math.max(0, data.settings.channels.indexOf(c.channel)) % CHANNEL_COLORS.length], borderRadius: 6 }} />)}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {ch.channels.map((c) => (
                <div key={c.channel} style={{ display: 'grid', gridTemplateColumns: '12px minmax(0, 1fr) auto 44px', gap: 10, alignItems: 'center', fontSize: 13 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: CHANNEL_COLORS[Math.max(0, data.settings.channels.indexOf(c.channel)) % CHANNEL_COLORS.length] }} />
                  <span className="ell" style={{ color: 'var(--ink-2)' }}>{c.channel}</span><strong>{formatCents(c.cents)}</strong>
                  <span style={{ textAlign: 'right', color: 'var(--muted)', fontWeight: 700 }}>{c.pct} %</span>
                </div>
              ))}
              {!ch.channels.length && <span style={{ color: 'var(--muted)', fontSize: 13 }}>Aucune vente déclarée</span>}
            </div>
            <div style={{ borderTop: '1px solid var(--card-3)', paddingTop: 12, display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span style={{ color: 'var(--muted)', display: 'flex', gap: 6, alignItems: 'center' }}>Ventes non déclarées<Info text="Hors micro-entreprise : elles restent des revenus perso et n’entrent ni dans le CA ni dans l’Urssaf." /></span>
              <strong>{ch.undeclared.count} · {formatCents(ch.undeclared.cents)}</strong>
            </div>
          </div>
        </section>
      </div>

      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
        { label: 'Modifier…', onClick: () => setDialog({ kind: 'sale', id: menu.sale.id }) },
        menu.sale.invoiceId ? { label: 'Ouvrir la facture', onClick: () => { const f = data.invoices.find((x) => x.id === menu.sale.invoiceId); if (f) open(f.file) } } : { label: 'Ajouter une facture…', onClick: () => setDialog({ kind: 'invoice', saleId: menu.sale.id }) },
        'sep',
        { label: 'Supprimer', danger: true, onClick: () => removeSale(menu.sale) },
      ]} />}
      {paidMenu && <ContextMenu x={paidMenu.x} y={paidMenu.y} onClose={() => setPaidMenu(null)} items={[
        { label: 'Modifier le paiement…', onClick: () => setDialog({ kind: 'urssaf', key: paidMenu.key }) },
        'sep',
        { label: 'Supprimer le paiement', danger: true, onClick: () => { if (window.confirm('Supprimer ce paiement ? La période redevient à payer et la dépense Urssaf liée disparaît d’Opérations.')) update((d) => unpayUrssaf(d, paidMenu.id)) } },
      ]} />}
      {dialog?.kind === 'sale' && <SaleDialog id={dialog.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'invoice' && <InvoiceDialog saleId={dialog.saleId} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'urssaf' && <UrssafDialog row={rows.find((r) => r.period.key === dialog.key)!} onClose={() => setDialog(null)} />}
    </>
  )
}

/** Prochaine échéance : le montant se corrige directement avant d'enregistrer, et le taux affiché suit (payé ÷ CA). */
function UrssafCard({ row, onDetail }: { row?: ReturnType<typeof urssafRows>[number]; onDetail: (key: string) => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const base = row ? row.paidCents ?? row.estimatedCents : 0
  const [draft, setDraft] = useState(editCents(base))
  if (!row) return <section className="panel" style={{ padding: '20px 22px' }}><strong style={{ fontSize: 16 }}>Prochaine échéance Urssaf</strong></section>
  const amount = parseAmount(draft) ?? 0
  const setting = rateAt(data, row.period.start)
  const shownRate = row.revenueCents > 0 ? amount / row.revenueCents : setting.total
  const paid = row.status === 'paid'
  const linked = row.id ? data.operations.find((o) => o.urssafPeriodId === row.id) : undefined
  const bank = data.accounts.filter((a) => !a.archived && a.type === 'checking')
  const save = () => {
    if (amount <= 0) return
    const accountId = linked?.accountId ?? (bank.find((a) => !isTransit(a)) ?? bank[0])?.id
    if (!accountId) return
    update((d) => payUrssaf(d, row.period, amount, accountId, row.paidOn ?? isoDay(new Date())))
  }
  const pct = (r: number) => `${(r * 100).toFixed(1).replace('.', ',')} %`
  return (
    <section className="panel" style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
      <strong style={{ fontSize: 16 }}>Prochaine échéance Urssaf</strong>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
          <span style={{ color: 'var(--ink-2)' }}>{row.period.label}{row.period.end >= isoDay(new Date()) ? ' (en cours)' : ''}</span>
          <span className="chip" style={{ background: row.status === 'late' ? 'var(--danger-bg)' : 'var(--card-2)', color: row.status === 'late' ? 'var(--orange)' : 'var(--ink)' }}>{long(row.period.dueDate)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span style={{ color: 'var(--muted)' }}>CA déclaré</span><strong>{formatCents(row.revenueCents)}</strong></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <span style={{ color: 'var(--muted)', display: 'flex', gap: 6, alignItems: 'center' }}>Taux
            <Info text={`Taux réglé : ${pct(setting.bic)} de cotisations (prestations BIC) + ${pct(setting.vl)} de versement libératoire = ${pct(setting.total)}. Le taux affiché suit le montant saisi ; c'est lui qui est retenu pour la période.`} /></span>
          <strong style={{ color: Math.abs(shownRate - setting.total) > 0.0005 ? 'var(--yellow)' : undefined }}>{pct(shownRate)}</strong>
        </div>
        <div style={{ height: 1, background: 'var(--card-3)' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <strong style={{ fontSize: 14 }}>{paid ? `Payé le ${short(row.paidOn!)}` : row.status === 'current' ? 'À prévoir' : 'À payer'}</strong>
          <div style={{ position: 'relative', width: 170 }}>
            <input className="qin" inputMode="decimal" aria-label="Montant versé" value={draft} style={{ height: 48, textAlign: 'right', paddingRight: 34, fontSize: 24, fontWeight: 800, color: paid ? 'var(--green)' : 'var(--orange)' }}
              onChange={(e) => { const v = e.target.value.replace(/\s|€/g, ''); if (/^\d*([.,]\d{0,2})?$/.test(v)) setDraft(v) }}
              onKeyDown={(e) => { if (e.key === 'Enter') save() }} />
            <span style={{ position: 'absolute', right: 12, top: 0, height: 48, display: 'flex', alignItems: 'center', color: 'var(--muted)', fontWeight: 800, fontSize: 20 }}>€</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button type="button" className="link" onClick={() => onDetail(row.period.key)}>Autre date ou compte…</button>
          <span className="grow" />
          <button type="button" className={paid ? 'pill soft' : 'pill ac'} disabled={amount <= 0 || (paid && amount === row.paidCents)} onClick={save}>{paid ? 'Modifier le paiement' : 'Enregistrer le paiement'}</button>
        </div>
      </div>
    </section>
  )
}
