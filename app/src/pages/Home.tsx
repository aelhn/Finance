// Accueil « Vue d'ensemble » (maquette Accueil, ECRANS.md 1) : grille de widgets 4 × 5 (1×1, 1×2, 2×2), titre de chaque
// widget = lien vers son écran. « Personnaliser » : widgets qui oscillent, glisser-déposer, × pour retirer, « Ajouter un
// widget » pour remettre un widget retiré, « Terminer » enregistre la disposition.
import { useMemo, useState } from 'react'
import { GripVertical, Plus, X } from 'lucide-react'
import { useStore } from '../data/store'
import { accountValues, capital, capitalSeries, investment } from '../data/capital'
import { budgetSummary } from '../data/budget'
import { revenue, urssafRows } from '../data/business'
import { monthStats } from '../data/ops'
import { valueSeries } from '../data/invest'
import { pendingKey } from '../data/pending'
import { formatCents, signedCents } from '../data/money'
import { isoDay } from '../data/demo'
import type { Data } from '../data/schema'
import { useNav, type Page } from '../nav'
import { MultiChart, monthly } from '../Chart'
import { DismissButton, pendingLine, usePending, usePendingFollow } from '../Pending'
import { ContextMenu, CountUp, Info, MONTH_NAMES, shiftMonth, useStored } from '../ui'
import { TYPES } from './Accounts'

type W = 'real' | 'theoretical' | 'month' | 'business' | 'accounts' | 'evolution' | 'todo' | 'budget' | 'savings' | 'pea'
const SIZE: Record<W, [number, number]> = { real: [1, 1], theoretical: [1, 1], month: [1, 1], business: [1, 1], accounts: [1, 2], evolution: [2, 2], todo: [1, 2], budget: [2, 2], savings: [1, 2], pea: [1, 2] }
const DEFAULT: W[] = ['real', 'theoretical', 'month', 'business', 'accounts', 'evolution', 'todo', 'budget', 'savings', 'pea']
const NAMES: Record<W, string> = { real: 'Capital réel', theoretical: 'Capital théorique', month: 'Mois en cours', business: 'Micro-entreprise', accounts: 'Soldes des comptes', evolution: 'Évolution du capital', todo: 'À faire', budget: 'Budget du mois écoulé', savings: 'Épargne par mois', pea: 'Placement' }

const euros = (c: number) => `${c < 0 ? String.fromCharCode(0x2212) : '+'} ${Math.round(Math.abs(c) / 100).toLocaleString('fr-FR')} €`
const lower = (m: string) => MONTH_NAMES[Number(m.slice(5)) - 1].toLowerCase()
const abbr = (m: string) => new Date(`${m}-15T12:00`).toLocaleDateString('fr-FR', { month: 'short' }) // « nov. »
const Chip = ({ text, tone }: { text: string; tone?: 'green' | 'orange' }) => (
  <span className="chip" style={tone ? { background: tone === 'green' ? '#7FCB9A1F' : '#F0A08A1F', color: `var(--${tone})` } : undefined}>{text}</span>
)
const Dot = ({ color }: { color: string }) => <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flex: '0 0 auto' }} />

export default function Home() {
  const data = useStore((s) => s.data)!
  const [stored, setStored] = useStored<W[]>('home-widgets', DEFAULT)
  const [draft, setDraft] = useState<W[] | null>(null)
  const [dragged, setDragged] = useState<W | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const list = (draft ?? stored).filter((w) => w in SIZE)
  const hidden = DEFAULT.filter((w) => !list.includes(w))
  const today = isoDay(new Date())
  const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  const move = (from: W, to: W) => {
    const next = list.filter((w) => w !== from)
    next.splice(next.indexOf(to) + (list.indexOf(from) < list.indexOf(to) ? 1 : 0), 0, from)
    setDraft(next)
  }

  return (
    <>
      <div className="head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h1>Vue d’ensemble</h1>
          <span style={{ fontSize: 14, color: 'var(--muted)' }}>{date[0].toUpperCase() + date.slice(1)}</span>
        </div>
        <span className="grow" />
        {draft ? <>
          {hidden.length > 0 && <button type="button" className="pill" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 6 }) }}><Plus size={16} />Ajouter un widget</button>}
          <button type="button" className="pill" onClick={() => setDraft(DEFAULT)}>Réinitialiser</button>
          <button type="button" className="pill ac" onClick={() => { setStored(draft); setDraft(null) }}>Terminer</button>
        </> : <button type="button" className="pill" onClick={() => setDraft(list)}>Personnaliser</button>}
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gridTemplateRows: 'repeat(5, minmax(0, 1fr))', gridAutoRows: 'minmax(0, 1fr)', gridAutoFlow: 'dense', gap: 16 }}>
        {list.map((w, i) => (
          <Widget key={w} w={w} data={data} today={today} edit={!!draft} odd={i % 2 === 1} dragging={dragged === w}
            onDragStart={() => setDragged(w)} onDragEnd={() => setDragged(null)} onDrop={() => { if (dragged && dragged !== w) move(dragged, w) }}
            onRemove={() => setDraft(list.filter((x) => x !== w))} />
        ))}
      </div>

      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={hidden.map((w) => ({ label: NAMES[w], onClick: () => setDraft([...list, w]) }))} />}
    </>
  )
}

function Widget({ w, data, today, edit, odd, dragging, onDragStart, onDragEnd, onDrop, onRemove }: {
  w: W; data: Data; today: string; edit: boolean; odd: boolean; dragging: boolean
  onDragStart: () => void; onDragEnd: () => void; onDrop: () => void; onRemove: () => void
}) {
  const { go } = useNav()
  const [cols, rows] = SIZE[w]
  const body = useWidget(w, data, today)
  if (!body) return null
  return (
    <section className={`panel${edit ? ' acc jig' : ''}${odd ? ' odd' : ''}${body.hl ? ' card hl' : ''}`} draggable={edit} aria-label={body.title}
      onDragStart={onDragStart} onDragEnd={onDragEnd} onDragOver={(e) => edit && e.preventDefault()} onDrop={onDrop}
      style={{ gridColumn: `span ${cols}`, gridRow: `span ${rows}`, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0, minWidth: 0, opacity: dragging ? 0.4 : 1, borderRadius: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        {edit && <GripVertical size={16} style={{ color: 'var(--muted)', flex: '0 0 auto' }} />}
        <button type="button" className="link ell" disabled={edit} onClick={() => go(body.page)} style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink)', padding: 0, border: 0, background: 'none' }}>{body.title}</button>
        {body.tip && <Info text={body.tip} />}
        <span className="grow" />
        {!edit && body.extra}
        {edit && <button type="button" className="close" aria-label={`Retirer ${body.title}`} onClick={onRemove} style={{ width: 28, height: 28, borderRadius: '50%', border: 0, background: 'var(--card-2)', color: 'var(--ink-2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={14} /></button>}
      </div>
      {body.content}
    </section>
  )
}

type Body = { title: string; page: Page; tip?: string; hl?: boolean; extra?: React.ReactNode; content: React.ReactNode }

/** Contenu de chaque widget (calculs mémorisés sur les données et le jour). */
function useWidget(w: W, d: Data, today: string): Body | null {
  const month = today.slice(0, 7), year = today.slice(0, 4)
  const monthAgo = `${shiftMonth(month, -1)}-${today.slice(8)}`
  const content = useMemo((): Body | null => {
    const big = (cents: number, chip?: React.ReactNode, color?: string) => (
      <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'baseline', gap: 10, minWidth: 0 }}>
        <strong style={{ fontSize: 32, fontWeight: 800, letterSpacing: '.01em', whiteSpace: 'nowrap', color }}><CountUp text={cents < 0 ? signedCents(cents) : formatCents(cents)} /></strong>
        {chip}
      </div>
    )
    switch (w) {
      case 'real':
      case 'theoretical': {
        const now = capital(d, today), before = capital(d, monthAgo)
        const key = w === 'real' ? 'realCents' : 'theoreticalCents'
        const delta = now[key] - before[key]
        return {
          title: NAMES[w], page: 'capital', hl: w === 'real',
          tip: `${w === 'real' ? 'Comptes courants, carte à débit différé (en-cours déduit) et épargne disponible.' : 'Capital réel + placements nets d’impôts + parts sociales + ce qu’on me doit − ce que je dois.'} Variation sur un mois : ${euros(delta)}.`,
          content: big(now[key], delta !== 0 && <Chip text={euros(delta)} tone={delta > 0 ? 'green' : 'orange'} />, w === 'real' ? 'var(--accent)' : undefined),
        }
      }
      case 'month': {
        const s = budgetSummary(d, month, 0, 0)
        const planned = d.operations.filter((o) => o.status === 'planned' && o.date.startsWith(month) && o.amountCents < 0 && o.kind !== 'transfer').reduce((t, o) => t - o.amountCents, 0)
        const ratio = s.expenseEnvelopes ? s.spentTotal / s.expenseEnvelopes : 0
        return {
          title: MONTH_NAMES[Number(month.slice(5)) - 1], page: 'budget',
          tip: `Reste à dépenser sur les enveloppes du mois. ${formatCents(planned)} de récurrents encore prévus.`,
          content: <>
            {big(s.remaining, <Chip text={`${Math.round(ratio * 100)} % dépensé`} tone={ratio > 1 ? 'orange' : undefined} />, s.remaining < 0 ? 'var(--orange)' : undefined)}
            <span className="bar" style={{ minWidth: 0, flex: 'none' }}><span style={{ width: `${Math.min(100, ratio * 100)}%`, background: ratio > 1 ? 'var(--orange)' : 'var(--accent)' }} /></span>
          </>,
        }
      }
      case 'business': {
        const next = urssafRows(d, today).find((r) => r.status !== 'paid' && r.status !== 'none')
        return {
          title: NAMES[w], page: 'entreprise',
          tip: `Chiffre d’affaires déclaré depuis le 1er janvier.${next ? ` Urssaf ${next.period.label} : ${formatCents(next.estimatedCents)} avant le ${next.period.dueDate.slice(8)}/${next.period.dueDate.slice(5, 7)}.` : ''}`,
          content: big(revenue(d, `${year}-01-01`, today), <Chip text={`CA ${year}`} />),
        }
      }
      case 'accounts': {
        const list = accountValues(d, today)
        return {
          title: NAMES[w], page: 'comptes',
          content: <div className="scroll" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-around' }}>
            {list.map(({ a, cents }) => (
              <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, minHeight: 34 }}>
                <Dot color={TYPES[a.type].color} />
                <span className="ell grow">{`${a.name}${a.mask ? ` ···${a.mask}` : ''}${a.type === 'card_deferred' ? ' (en-cours)' : ''}`}</span>
                <strong style={{ whiteSpace: 'nowrap', color: cents < 0 ? 'var(--orange)' : undefined }}>{cents < 0 ? signedCents(cents) : formatCents(cents)}</strong>
              </div>
            ))}
          </div>,
        }
      }
      case 'evolution': {
        const start = [...d.accounts.map((a) => a.openingDate), ...d.operations.map((o) => o.date)].sort()[0] ?? today
        const s = capitalSeries(d, start, today)
        const pts = (v: number[]) => monthly(s.days.map((day, i) => [day, v[i]] as [string, number]))
        const delta = s.theoretical.at(-1)! - s.theoretical[0]
        return {
          title: NAMES[w], page: 'capital',
          extra: <span style={{ display: 'flex', gap: 14, fontSize: 12, fontWeight: 700, color: 'var(--ink-2)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 2, background: 'var(--teal)' }} />Théorique</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 2, background: 'var(--accent)' }} />Réel</span>
          </span>,
          content: <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <strong style={{ fontSize: 28, fontWeight: 800 }}><CountUp text={formatCents(s.theoretical.at(-1)!)} /></strong>
              {delta !== 0 && <Chip text={`${euros(delta)} depuis ${abbr(start.slice(0, 7))} ${start.slice(2, 4)}`} tone={delta > 0 ? 'green' : 'orange'} />}
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <MultiChart curves={[{ name: 'Capital théorique', color: '#5FC4B8', points: pts(s.theoretical) }, { name: 'Capital réel', color: '#6FA3D9', points: pts(s.real) }]} />
            </div>
          </>,
        }
      }
      case 'todo': return null // rendu à part (navigation au clic)
      case 'budget': {
        const prev = shiftMonth(month, -1)
        const rows = budgetSummary(d, prev, 1, 0).rows.filter((r) => r.envelopeCents && r.group !== 'savings').sort((a, b) => b.envelopeCents! - a.envelopeCents!).slice(0, 6)
        return {
          title: `Budget de ${lower(prev)}`, page: 'budget',
          content: <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-around' }}>
            {rows.map((r) => {
              const over = r.spentCents > r.envelopeCents!
              return (
                <div key={r.category.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                    <Dot color={r.category.color} /><strong className="grow">{r.category.name}</strong>
                    <span style={{ color: over ? 'var(--orange)' : undefined }}>{formatCents(r.spentCents)}</span>
                    <span style={{ color: 'var(--muted)' }}>/ {formatCents(r.envelopeCents!)}</span>
                  </div>
                  <span className="bar" style={{ minWidth: 0, height: 5, flex: 'none' }}><span style={{ width: `${Math.min(100, (r.spentCents / r.envelopeCents!) * 100)}%`, background: over ? 'var(--orange)' : r.category.color }} /></span>
                </div>
              )
            })}
            {!rows.length && <span style={{ color: 'var(--muted)', fontSize: 14, textAlign: 'center' }}>Aucune enveloppe en {lower(prev)}</span>}
          </div>,
        }
      }
      case 'savings': {
        const months: [string, number][] = []
        for (let m = `${year}-01`; m <= month; m = shiftMonth(m, 1)) months.push([m, monthStats(d, m).savingCents])
        const total = months.reduce((t, [, v]) => t + v, 0)
        const pos = Math.max(0, ...months.map(([, v]) => v)), neg = Math.max(0, ...months.map(([, v]) => -v))
        return {
          title: NAMES[w], page: 'capital', tip: `Revenus − dépenses de chaque mois de ${year}, virements exclus.`,
          content: <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <strong style={{ fontSize: 28, fontWeight: 800, color: total >= 0 ? 'var(--green)' : 'var(--orange)' }}><CountUp text={euros(total)} /></strong>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>en {year}</span>
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 5 }}>
              {months.map(([m, v]) => (
                <div key={m} title={`${MONTH_NAMES[Number(m.slice(5)) - 1]} : ${signedCents(v)}`} style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div style={{ flex: pos, display: 'flex', alignItems: 'flex-end' }}>{v > 0 && <span className="bary" style={{ width: '100%', height: `${(v / pos) * 100}%`, background: 'var(--green)', borderRadius: '5px 5px 0 0' }} />}</div>
                  <div style={{ flex: neg, display: 'flex', alignItems: 'flex-start' }}>{v < 0 && <span className="bary neg" style={{ width: '100%', height: `${(-v / neg) * 100}%`, background: 'var(--orange)', borderRadius: '0 0 5px 5px' }} />}</div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--muted)' }}><span>{abbr(months[0][0])}</span><span>{abbr(month)}</span></div>
          </>,
        }
      }
      case 'pea': {
        const a = d.accounts.find((x) => x.type === 'investment' && !x.archived && x.openingDate <= today)
        if (!a) return null
        const inv = investment(d, a, today)
        const s = valueSeries(d, a, a.openingDate, today)
        const pts = (v: number[]) => monthly(s.days.map((day, i) => [day, v[i]] as [string, number]))
        const pct = inv.depositsCents > 0 ? inv.gainCents / inv.depositsCents : 0
        const target = d.assets.filter((x) => x.accountId === a.id).reduce((t, x) => t + (x.monthlyTargetCents ?? 0), 0)
        return {
          title: `${a.name}${a.institution ? ` ${a.institution}` : ''}`, page: 'investissement',
          tip: `${signedCents(inv.gainCents)} sur ${formatCents(inv.depositsCents)} versés, au cours du jour.${target ? ` Versement visé : ${formatCents(target)} par mois.` : ''}`,
          content: <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <strong style={{ fontSize: 28, fontWeight: 800 }}><CountUp text={formatCents(inv.valueCents)} /></strong>
              {Math.round(pct * 1000) !== 0 && <Chip text={`${pct >= 0 ? '+' : String.fromCharCode(0x2212)}${Math.abs(pct * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`} tone={pct > 0 ? 'green' : 'orange'} />}
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <MultiChart zoom={false} curves={[{ name: 'Valeur', color: '#5FC4B8', points: pts(s.total) }, { name: 'Versé', color: '#5FC4B8', points: pts(s.deposits), dashed: true, step: true }]} />
            </div>
          </>,
        }
      }
    }
  }, [w, d, today, monthAgo, month, year])
  const todo = useTodo(w === 'todo', d, today)
  return w === 'todo' ? todo : content
}

function useTodo(active: boolean, d: Data, today: string): Body | null {
  const follow = usePendingFollow()
  const { items, dismiss } = usePending(active ? d : null, today)
  if (!active) return null
  return {
    title: NAMES.todo, page: 'operations',
    content: <div className="scroll" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {items.map((p) => {
        const [tag, label, amount, when] = pendingLine(p)
        const tone = (p.kind === 'urssaf' && p.late) || p.kind === 'installment' ? 'var(--orange)' : p.kind === 'tricount' || p.kind === 'deposit' || p.kind === 'invest' ? 'var(--teal)' : 'var(--yellow)'
        return (
          <div key={pendingKey(p)} style={{ display: 'flex', alignItems: 'center', gap: 4, borderRadius: 12, background: 'var(--card-2)', paddingLeft: 6 }}>
            <DismissButton onClick={() => dismiss(p)} />
            <button type="button" className="up grow" onClick={() => follow(p)}
              style={{ display: 'grid', gridTemplateColumns: '8px minmax(0, 1fr) auto', alignItems: 'center', gap: '2px 12px', padding: '10px 12px 10px 4px', borderRadius: 12, background: 'transparent', border: 0, textAlign: 'left', minWidth: 0 }}>
              <Dot color={tone} />
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <strong className="ell" title={label} style={{ fontSize: 14 }}>{label}</strong>
                <span className="ell" style={{ fontSize: 12, color: 'var(--muted)' }}>{when ? `${tag} · ${when}` : tag}</span>
              </span>
              <strong style={{ whiteSpace: 'nowrap', fontSize: 14, color: p.kind === 'tricount' && p.amountCents > 0 ? 'var(--green)' : undefined }}>{amount}</strong>
            </button>
          </div>
        )
      })}
      {!items.length && <span style={{ color: 'var(--muted)', fontSize: 14, textAlign: 'center', margin: 'auto' }}>Rien à faire</span>}
    </div>,
  }
}
