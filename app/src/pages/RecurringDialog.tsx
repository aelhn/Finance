// Fenêtre Nouveau / Modifier un récurrent : libellé, montant (dépense ou revenu), jour, catégorie, compte, volet,
// fréquence (mensuel, trimestriel à partir d'un mois, annuel en un mois), début et fin facultatifs.
import { useState } from 'react'
import { useStore } from '../data/store'
import { editCents, parseAmount } from '../data/money'
import { MONTHS_SHORT, quarterMonths } from '../data/recurrings'
import { uid, type Recurring } from '../data/schema'
import { Modal, Select } from '../ui'
import { accountShort } from './Operations'

const VOLETS = [
  { value: 'perso', label: 'Perso', color: 'var(--ink-2)' }, { value: 'business', label: 'Entreprise', color: 'var(--violet)' },
  { value: 'invest', label: 'Investissement', color: 'var(--teal)' },
] as const

export default function RecurringDialog({ id, copy, onClose, onSaved }: { id?: string; copy?: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const old = id ? data.recurrings.find((r) => r.id === id) : undefined
  const editing = !!old && !copy
  const accounts = data.accounts.filter((a) => !a.archived && a.type !== 'shared' && a.type !== 'debt')
  const [income, setIncome] = useState((old?.amountCents ?? -1) > 0)
  const [amount, setAmount] = useState(old ? editCents(old.amountCents) : '')
  const [label, setLabel] = useState(old ? `${old.label}${copy ? ' (copie)' : ''}` : '')
  const [day, setDay] = useState(String(old?.day ?? new Date().getDate()))
  const [categoryId, setCategoryId] = useState(old?.categoryId ?? '')
  const [accountId, setAccountId] = useState(old?.accountId ?? accounts.find((a) => a.type === 'checking')?.id ?? '')
  const [volet, setVolet] = useState<Recurring['volet']>(old?.volet ?? 'perso')
  const [frequency, setFrequency] = useState<Recurring['frequency']>(old?.frequency ?? 'monthly')
  const [month, setMonth] = useState(Math.min(...(old?.months?.length ? old.months : [new Date().getMonth() + 1])))
  const [start, setStart] = useState(old?.start ?? '')
  const [end, setEnd] = useState(old?.end ?? '')
  const [tried, setTried] = useState(false)

  const cents = parseAmount(amount) ?? 0
  const dayN = Number(day)
  const error = cents <= 0 ? 'Montant obligatoire' : !label.trim() ? 'Libellé obligatoire' : !(dayN >= 1 && dayN <= 31) ? 'Jour entre 1 et 31'
    : !categoryId ? 'Catégorie obligatoire' : !accountId ? 'Compte obligatoire' : start && end && end < start ? 'La fin est avant le début' : ''

  const save = () => {
    setTried(true)
    if (error) return
    const r: Recurring = {
      id: editing ? old!.id : uid(), label: label.trim(), amountCents: income ? cents : -cents, categoryId, accountId, volet, day: dayN, frequency,
      ...(frequency === 'quarterly' ? { months: quarterMonths(month) } : frequency === 'yearly' ? { months: [month] } : {}),
      active: old?.active ?? true, ...(start ? { start } : {}), ...(end ? { end } : {}),
    }
    update((d) => ({ ...d, recurrings: editing ? d.recurrings.map((x) => (x.id === r.id ? r : x)) : [...d.recurrings, r] }))
    onSaved(r.id)
    onClose()
  }
  const cats = data.settings.categories.filter((c) => !c.archived && c.kind === (income ? 'income' : 'expense'))
  const bad = (cond: boolean) => (tried && cond ? 'qin bad' : 'qin')
  const monthInput = (value: string, set: (v: string) => void, aria: string) => (
    <input className="qin" type="month" aria-label={aria} value={value} onChange={(e) => set(e.target.value)}
      onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* déjà ouvert */ } }} style={{ colorScheme: 'dark', textAlign: 'center', cursor: 'pointer' }} />
  )

  return (
    <Modal label={editing ? 'Modifier le récurrent' : 'Nouveau récurrent'} onClose={onClose} onEnter={save}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2>{editing ? 'Modifier le récurrent' : 'Nouveau récurrent'}</h2>
        <div className="seg" style={{ background: 'var(--card-2)' }}>
          {([[false, 'Dépense'], [true, 'Revenu']] as const).map(([v, l]) => (
            <button key={l} type="button" className={income === v ? 'on' : ''} onClick={() => { setIncome(v); setCategoryId('') }}>{l}</button>
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '170px minmax(0, 1fr)', gap: 14 }}>
        <label className="fl">Montant
          <div style={{ position: 'relative' }}>
            <input className={bad(cents <= 0)} inputMode="decimal" autoFocus={!editing} value={amount} style={{ textAlign: 'right', fontWeight: 800, paddingRight: 30 }}
              onChange={(e) => { const v = e.target.value.replace(/\s|€/g, ''); if (/^\d*([.,]\d{0,2})?$/.test(v)) setAmount(v) }} />
            <span style={{ position: 'absolute', right: 12, top: 0, height: 42, display: 'flex', alignItems: 'center', color: 'var(--muted)', fontWeight: 800 }}>€</span>
          </div>
        </label>
        <label className="fl">Libellé<input className={bad(!label.trim())} value={label} onChange={(e) => setLabel(e.target.value)} /></label>
        <label className="fl">Jour du mois<input className={bad(!(dayN >= 1 && dayN <= 31))} inputMode="numeric" value={day} style={{ textAlign: 'center' }}
          onChange={(e) => /^\d{0,2}$/.test(e.target.value) && setDay(e.target.value)} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
          <div className="fl">Catégorie<Select ariaLabel="Catégorie" className="selw q" value={categoryId} onChange={setCategoryId}
            options={[{ value: '', label: 'Choisir…' }, ...cats.map((c) => ({ value: c.id, label: c.name }))]} /></div>
          <div className="fl">Compte<Select ariaLabel="Compte" className="selw q" value={accountId} onChange={setAccountId}
            options={accounts.map((a) => ({ value: a.id, label: accountShort(a) }))} /></div>
        </div>
      </div>
      <div className="fl">Fréquence
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="seg" style={{ background: 'var(--card-2)' }}>
            {([['monthly', 'Mensuel'], ['quarterly', 'Trimestriel'], ['yearly', 'Annuel']] as const).map(([v, l]) => (
              <button key={v} type="button" className={frequency === v ? 'on' : ''} onClick={() => setFrequency(v)}>{l}</button>
            ))}
          </div>
          {frequency !== 'monthly' && (
            <div style={{ width: 220 }}>
              <Select ariaLabel={frequency === 'yearly' ? 'Mois' : 'Premier mois'} className="selw q" value={String(month)} onChange={(v) => setMonth(Number(v))}
                label={frequency === 'yearly' ? `En ${MONTHS_SHORT[month - 1]}` : quarterMonths(month).map((m) => MONTHS_SHORT[m - 1]).join(' ')}
                options={MONTHS_SHORT.map((m, i) => ({ value: String(i + 1), label: frequency === 'yearly' ? m : quarterMonths(i + 1).map((x) => MONTHS_SHORT[x - 1]).join(' ') }))} />
            </div>
          )}
        </div>
      </div>
      <div className="fl">Volet
        <div className="seg" style={{ background: 'var(--card-2)', alignSelf: 'flex-start' }}>
          {VOLETS.map((v) => (
            <button key={v.value} type="button" className={volet === v.value ? 'on' : ''} onClick={() => setVolet(v.value)}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: v.color }} />{v.label}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
        <label className="fl">Début (facultatif){monthInput(start, setStart, 'Début')}</label>
        <label className="fl">Fin (facultative){monthInput(end, setEnd, 'Fin')}</label>
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4 }}>
        <span className="grow msg">{tried ? error : ''}</span>
        <button type="button" className="pill soft" onClick={onClose}>Annuler</button>
        <button type="button" className="pill ac" onClick={save}>{editing ? 'Enregistrer' : 'Ajouter'}</button>
      </div>
    </Modal>
  )
}
