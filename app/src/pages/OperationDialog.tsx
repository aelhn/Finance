// Fenêtre Détail / Nouvelle opération (ECRANS.md 2, cahier 2 bis) : Dépense / Revenu / Virement, montant en euros,
// libellé avec autocomplétion (Tab), date au calendrier, listes de Paramètres, volet, partage Tricount, dette, note.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../data/store'
import { deleteOps, labelSuggestion, saveDraft, type Draft } from '../data/edit'
import { editCents, formatCents, parseAmount } from '../data/money'
import { installmentsStatus } from '../data/ops'
import type { Operation } from '../data/schema'
import { Modal, Select } from '../ui'
import { isoDay } from '../data/demo'
import { accountShort } from './Operations'

// complete : opération proposée « à confirmer » (paiement Urssaf…) que l'utilisateur complète ; Enregistrer la confirme.
export type DialogMode = { mode: 'new'; shareAccountId?: string } | { mode: 'edit' | 'duplicate'; id: string; focus?: 'note' | 'debt'; complete?: boolean }
type Kind = Operation['kind']
const VOLETS = [
  { value: 'perso', label: 'Perso', color: 'var(--ink-2)' }, { value: 'business', label: 'Entreprise', color: 'var(--violet)' },
  { value: 'invest', label: 'Investissement', color: 'var(--teal)' },
] as const

export default function OperationDialog({ mode, month, onClose }: { mode: DialogMode; month: string; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const accounts = data.accounts.filter((a) => !a.archived)
  const source = mode.mode === 'new' ? undefined : data.operations.find((o) => o.id === mode.id)
  // Un virement s'édite depuis son côté sortie.
  const pair = source?.transferId ? data.operations.find((o) => o.transferId === source.transferId && o.id !== source.id) : undefined
  const from = source && pair && source.amountCents > 0 ? pair : source
  const to = from === source ? pair : source
  const isNew = mode.mode !== 'edit'
  const defaultAccount = (accounts.find((a) => a.type === 'card_deferred') ?? accounts.find((a) => a.type === 'checking') ?? accounts[0])?.id ?? ''

  const [kind, setKind] = useState<Kind>(from?.kind ?? 'expense')
  const [amount, setAmount] = useState(from ? editCents(from.amountCents) : '')
  const [label, setLabel] = useState(from?.label ?? '')
  const [date, setDate] = useState(mode.mode === 'edit' && from ? from.date : isoDay(new Date()))
  const [categoryId, setCategoryId] = useState(from?.categoryId ?? '')
  const [accountId, setAccountId] = useState(from?.accountId ?? defaultAccount)
  const [toAccountId, setToAccountId] = useState(to?.accountId ?? '')
  const [volet, setVolet] = useState<Operation['volet']>(from?.volet ?? 'perso')
  const [shareAccountId, setShareAccountId] = useState(from?.shareAccountId ?? (mode.mode === 'new' ? mode.shareAccountId ?? '' : ''))
  const [share, setShare] = useState(from?.shareCents ? editCents(from.shareCents) : '')
  const [debtId, setDebtId] = useState(from?.debtId ?? '')
  const [note, setNote] = useState(from?.note ?? '')
  const [labelFocus, setLabelFocus] = useState(false)
  const [tried, setTried] = useState(false)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (mode.mode !== 'new' && mode.focus === 'note') noteRef.current?.focus() }, [mode])

  const cents = parseAmount(amount) ?? 0
  // Part de l'autre : saisie, sinon le partage par défaut (Paramètres, 50 %) du montant.
  const defaultShare = cents ? Math.round(cents * data.settings.entry.defaultSharePct / 100) : 0
  const shareCents = share ? parseAmount(share) ?? 0 : defaultShare
  const suggestion = data.settings.entry.autocomplete && labelFocus && label ? labelSuggestion(data, month, label) : null
  const errors = {
    amount: cents <= 0 ? 'Montant obligatoire' : '',
    label: !label.trim() ? 'Libellé obligatoire' : '',
    category: kind !== 'transfer' && !categoryId ? 'Catégorie obligatoire' : '',
    to: kind === 'transfer' && (!toAccountId || toAccountId === accountId) ? 'Choisissez l’autre compte' : '',
    share: shareAccountId && (shareCents <= 0 || shareCents >= cents) ? 'Part de l’autre entre 0 et le montant' : '',
  }
  const firstError = Object.values(errors).find(Boolean)
  // Doublon (Paramètres) : même compte, même jour, même montant ; simple signal, l'enregistrement reste possible.
  const duplicate = data.settings.entry.duplicateCheck && mode.mode !== 'edit' && cents > 0
    && data.operations.some((o) => o.accountId === accountId && o.date === date && Math.abs(o.amountCents) === cents)

  const save = () => {
    setTried(true)
    if (firstError) return
    const draft: Draft = {
      id: mode.mode === 'edit' ? from?.id : undefined, kind, date, amountCents: cents, label, accountId, volet, note,
      ...(kind === 'transfer' ? { toAccountId } : { categoryId }),
      ...(kind === 'expense' && shareAccountId ? { shareAccountId, shareCents } : {}),
      ...(kind === 'expense' && debtId ? { debtId } : {}),
      ...(isNew || (mode.mode === 'edit' && mode.complete) ? { status: 'done' as const } : {}),
    }
    update((d) => saveDraft(d, draft).data)
    onClose()
  }
  const remove = () => {
    if (!from || !window.confirm(from.transferId ? 'Supprimer ce virement (ses deux côtés) ?' : 'Supprimer cette opération ?')) return
    update((d) => deleteOps(d, [from.id]))
    onClose()
  }
  // Libellé tapé : chiffres et une virgule (2 décimales au plus) pour les montants.
  const money = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => { const v = e.target.value.replace(/\s|€/g, ''); if (/^\d*([.,]\d{0,2})?$/.test(v)) set(v) }
  const acceptSuggestion = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !suggestion) return
    e.preventDefault()
    setLabel(suggestion)
    const like = data.operations.find((o) => o.label === suggestion) // compte et catégorie de la dernière saisie au même libellé
    if (like && !categoryId && like.categoryId) setCategoryId(like.categoryId)
    if (like && isNew) setAccountId(like.accountId)
  }

  const cats = data.settings.categories.filter((c) => !c.archived && c.kind === (kind === 'income' ? 'income' : 'expense'))
  const accountOptions = accounts.map((a) => ({ value: a.id, label: accountShort(a) }))
  const debts = data.debts.filter((x) => !x.archived && !x.closedOn && x.kind === 'installments')
  const shared = accounts.filter((a) => a.type === 'shared')
  const bad = (k: keyof typeof errors) => (tried && errors[k] ? 'qin bad' : 'qin')

  // Origine et liens (fenêtre de détail).
  const origin = !from ? null : from.source === 'import'
    ? `Importée d’un relevé${data.imports.find((b) => b.id === from.importId) ? ` (${data.imports.find((b) => b.id === from.importId)!.file})` : ''}`
    : from.source === 'recurring' ? `Ajoutée par le récurrent « ${data.recurrings.find((r) => r.id === from.recurringId)?.label ?? '?'} »` : 'Saisie à la main'
  const links = !from ? [] : [
    from.status === 'planned' && 'À confirmer',
    from.saleId && (() => { const s = data.sales.find((x) => x.id === from.saleId); return s && `Vente « ${s.label} » · ${s.declared === 'yes' ? 'déclarée' : s.declared === 'no' ? 'non déclarée' : 'à vérifier'}` })(),
    from.debtId && (() => { const x = data.debts.find((y) => y.id === from.debtId); return x && `Dette « ${x.label} » · reste ${formatCents(installmentsStatus(x, data, date).remainingCents)}` })(),
    from.tradeId && 'Achat de titres lié',
  ].filter(Boolean) as string[]

  const title = mode.mode === 'edit' ? (mode.complete ? 'Compléter la dépense' : 'Détail de l’opération') : 'Nouvelle opération'
  return (
    <Modal label={title} onClose={onClose} onEnter={save}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2>{title}</h2>
        {isNew ? (
          <div className="seg" style={{ background: 'var(--card-2)' }}>
            {([['expense', 'Dépense'], ['income', 'Revenu'], ['transfer', 'Virement']] as const).filter(([k]) => k !== 'transfer' || accounts.length > 1).map(([k, l]) => (
              <button key={k} type="button" className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setCategoryId('') }}>{l}</button>
            ))}
          </div>
        ) : <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>{{ expense: 'Dépense', income: 'Revenu', transfer: 'Virement entre mes comptes' }[kind]}</span>}
      </div>

      {origin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderRadius: 12, background: '#20252C', padding: '10px 14px', fontSize: 13, color: 'var(--ink-2)' }}>
          <span>{origin}</span>
          {links.map((l) => <span key={l} style={{ color: 'var(--accent-soft)' }}>{l}</span>)}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '170px minmax(0, 1fr)', gap: 14 }}>
        <label className="fl">Montant
          <div style={{ position: 'relative' }}>
            <input className={bad('amount')} inputMode="decimal" autoFocus={isNew} value={amount} onChange={money(setAmount)} style={{ textAlign: 'right', fontWeight: 800, paddingRight: 30 }} />
            <span style={{ position: 'absolute', right: 12, top: 0, height: 42, display: 'flex', alignItems: 'center', color: 'var(--muted)', fontWeight: 800 }}>€</span>
          </div>
        </label>
        <label className="fl">Libellé
          <div style={{ position: 'relative' }}>
            {suggestion && <span className="ghost" aria-hidden="true"><span style={{ visibility: 'hidden' }}>{label}</span><i>{suggestion.slice(label.length)}</i></span>}
            <input className={bad('label')} value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={acceptSuggestion}
              onFocus={() => setLabelFocus(true)} onBlur={() => setLabelFocus(false)} style={{ background: suggestion ? 'transparent' : undefined, position: 'relative' }} />
          </div>
        </label>
        <label className="fl">Date
          <input className="qin" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)}
            onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* déjà ouvert */ } }} style={{ colorScheme: 'dark', textAlign: 'center', cursor: 'pointer' }} />
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
          {kind === 'transfer' ? (
            <>
              <div className="fl">De<Select ariaLabel="Compte débité" className="selw q" value={accountId} onChange={setAccountId} options={accountOptions} /></div>
              <div className="fl">Vers<Select ariaLabel="Compte crédité" className={tried && errors.to ? 'selw q bad' : 'selw q'} value={toAccountId} onChange={setToAccountId}
                options={[{ value: '', label: 'Choisir…' }, ...accountOptions.filter((a) => a.value !== accountId)]} /></div>
            </>
          ) : (
            <>
              <div className="fl">Catégorie<Select ariaLabel="Catégorie" className="selw q" value={categoryId} onChange={setCategoryId}
                options={[{ value: '', label: 'Choisir…' }, ...cats.map((c) => ({ value: c.id, label: c.name }))]} /></div>
              <div className="fl">Compte<Select ariaLabel="Compte" className="selw q" value={accountId} onChange={setAccountId} options={accountOptions} /></div>
            </>
          )}
        </div>
      </div>

      <div className="fl">Volet
        <div className="seg" style={{ background: 'var(--card-2)', alignSelf: 'flex-start' }}>
          {VOLETS.map((v) => (
            <button key={v.value} type="button" className={volet === v.value ? 'on' : ''} onClick={() => setVolet(v.value)} style={{ textTransform: 'none', letterSpacing: 0 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: v.color }} />{v.label}
            </button>
          ))}
        </div>
      </div>

      {kind === 'expense' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 150px minmax(0, 1fr)', gap: 14 }}>
          <div className="fl">Partage<Select ariaLabel="Partage" className="selw q" value={shareAccountId}
            onChange={(v) => { setShareAccountId(v); if (v && !share && cents) setShare(editCents(Math.round(cents * data.settings.entry.defaultSharePct / 100))) }}
            options={[{ value: '', label: 'Non partagée' }, ...shared.map((a) => ({ value: a.id, label: a.name }))]} /></div>
          <label className="fl">Part de l’autre
            <div style={{ position: 'relative' }}>
              <input className={bad('share')} inputMode="decimal" disabled={!shareAccountId} value={shareAccountId ? share || (defaultShare ? editCents(defaultShare) : '') : ''} onChange={money(setShare)} style={{ textAlign: 'right', paddingRight: 30 }} />
              <span style={{ position: 'absolute', right: 12, top: 0, height: 42, display: 'flex', alignItems: 'center', color: 'var(--muted)', fontWeight: 800 }}>€</span>
            </div>
          </label>
          <div className="fl">Dette<Select ariaLabel="Dette" className="selw q" value={debtId} onChange={setDebtId}
            options={[{ value: '', label: 'Aucune' }, ...debts.map((x) => ({ value: x.id, label: `${x.label} · ${x.installments ?? '?'} fois` }))]} /></div>
        </div>
      )}

      <label className="fl">Note<textarea ref={noteRef} className="qin" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4 }}>
        {mode.mode === 'edit' && <button type="button" className="pill danger" onClick={remove}>Supprimer</button>}
        <span className="grow msg" style={!(tried && firstError) && duplicate ? { color: 'var(--yellow)' } : undefined}>{tried && firstError ? firstError : duplicate ? 'Une opération du même montant existe déjà ce jour sur ce compte' : ''}</span>
        <button type="button" className="pill soft" onClick={onClose}>Annuler</button>
        <button type="button" className="pill ac" onClick={save}>{mode.mode === 'edit' && mode.complete ? 'Enregistrer la dépense' : 'Enregistrer'}</button>
      </div>
    </Modal>
  )
}
