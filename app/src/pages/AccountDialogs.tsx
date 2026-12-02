// Fenêtres de l'écran Comptes : ajouter / renommer un compte, ajuster le solde.
import { useState } from 'react'
import { useStore } from '../data/store'
import { balance } from '../data/capital'
import { editCents, formatCents, parseAmount, signedCents } from '../data/money'
import { isoDay } from '../data/demo'
import { uid, type Account } from '../data/schema'
import { Info, Modal, Select } from '../ui'
import { TYPES } from './Accounts'

const euro = (value: string, set: (v: string) => void, bad: boolean, signed = false) => (
  <div style={{ position: 'relative' }}>
    <input className={bad ? 'qin bad' : 'qin'} inputMode="decimal" value={value} style={{ textAlign: 'right', fontWeight: 800, paddingRight: 30 }}
      onChange={(e) => { const v = e.target.value.replace(/\s|€/g, ''); if ((signed ? /^-?\d*([.,]\d{0,2})?$/ : /^\d*([.,]\d{0,2})?$/).test(v)) set(v) }} />
    <span style={{ position: 'absolute', right: 12, top: 0, height: 42, display: 'flex', alignItems: 'center', color: 'var(--muted)', fontWeight: 800 }}>€</span>
  </div>
)
const dateInput = (value: string, set: (v: string) => void) => (
  <input className="qin" type="date" value={value} onChange={(e) => e.target.value && set(e.target.value)}
    onClick={(e) => { try { e.currentTarget.showPicker() } catch { /* déjà ouvert */ } }} style={{ colorScheme: 'dark', textAlign: 'center', cursor: 'pointer' }} />
)
const Buttons = ({ msg, onClose, onSave, label = 'Enregistrer' }: { msg: string; onClose: () => void; onSave: () => void; label?: string }) => (
  <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4 }}>
    <span className="grow msg">{msg}</span>
    <button type="button" className="pill soft" onClick={onClose}>Annuler</button>
    <button type="button" className="pill ac" onClick={onSave}>{label}</button>
  </div>
)

/** Ajouter un compte (nom, type, banque, 3 derniers chiffres, solde de départ) ou renommer un compte existant. */
export function AccountDialog({ id, onClose }: { id?: string; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const old = id ? data.accounts.find((a) => a.id === id) : undefined
  const [name, setName] = useState(old?.name ?? '')
  const [type, setType] = useState<Account['type']>(old?.type ?? 'checking')
  const [institution, setInstitution] = useState(old?.institution ?? '')
  const [mask, setMask] = useState(old?.mask ?? '')
  const [opening, setOpening] = useState('')
  const [date, setDate] = useState(isoDay(new Date()))
  const [tried, setTried] = useState(false)
  const error = !name.trim() ? 'Nom obligatoire' : mask && !/^\d{3}$/.test(mask) ? '3 chiffres pour la fin du numéro' : ''

  const save = () => {
    setTried(true)
    if (error) return
    const fields = { name: name.trim(), ...(institution.trim() ? { institution: institution.trim() } : { institution: undefined }), ...(mask ? { mask } : { mask: undefined }) }
    if (old) update((d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === old.id ? JSON.parse(JSON.stringify({ ...a, ...fields })) : a)) }))
    else update((d) => ({ ...d, accounts: [...d.accounts, JSON.parse(JSON.stringify({
      id: uid(), ...fields, type, openingBalanceCents: parseAmount(opening) ?? 0, openingDate: date, ...(type === 'investment' ? { openedOn: date } : {}), archived: false,
    }))] }))
    onClose()
  }
  return (
    <Modal label={old ? 'Renommer le compte' : 'Ajouter un compte'} width={520} onClose={onClose} onEnter={save}>
      <h2>{old ? 'Renommer le compte' : 'Ajouter un compte'}</h2>
      <label className="fl">Nom<input className={tried && !name.trim() ? 'qin bad' : 'qin'} autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 120px', gap: 14 }}>
        <div className="fl">Type<Select ariaLabel="Type de compte" className="selw q" value={type} onChange={setType} disabled={!!old}
          options={(Object.keys(TYPES) as Account['type'][]).map((t) => ({ value: t, label: TYPES[t].label }))} /></div>
        <label className="fl">Banque<input className="qin" value={institution} onChange={(e) => setInstitution(e.target.value)} /></label>
        <label className="fl">Fin du n°<input className={tried && mask && !/^\d{3}$/.test(mask) ? 'qin bad' : 'qin'} inputMode="numeric" maxLength={3} value={mask}
          onChange={(e) => /^\d{0,3}$/.test(e.target.value) && setMask(e.target.value)} style={{ textAlign: 'center' }} /></label>
      </div>
      {!old && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
          <label className="fl">Solde de départ{euro(opening, setOpening, false, true)}</label>
          <label className="fl">Au{dateInput(date, setDate)}</label>
        </div>
      )}
      <Buttons msg={tried ? error : ''} onClose={onClose} onSave={save} label={old ? 'Enregistrer' : 'Ajouter'} />
    </Modal>
  )
}

/** Recaler le solde sur la banque : l'écart est reporté sur le solde de départ du compte. */
export function AdjustDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const data = useStore((s) => s.data)!
  const update = useStore((s) => s.update)
  const a = data.accounts.find((x) => x.id === id)!
  const [date, setDate] = useState(isoDay(new Date()))
  const computed = balance(data, a.id, date)
  const [real, setReal] = useState(editCents(computed).replace(/^/, computed < 0 ? '-' : ''))
  const target = parseAmount(real)
  const gap = target === null ? 0 : target - computed
  const save = () => {
    if (target === null) return
    if (gap) update((d) => ({ ...d, accounts: d.accounts.map((x) => (x.id === a.id ? { ...x, openingBalanceCents: x.openingBalanceCents + gap } : x)) }))
    onClose()
  }
  return (
    <Modal label="Ajuster le solde" width={520} onClose={onClose} onEnter={save}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2>Ajuster le solde · {a.name}</h2>
        <Info text="L’écart est reporté sur le solde de départ du compte : les opérations ne changent pas, toutes les courbes se décalent d’autant." />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
        <label className="fl">{a.type === 'investment' ? 'Espèces réelles au' : 'Solde réel au'}{dateInput(date, setDate)}</label>
        <label className="fl">Montant{euro(real, setReal, target === null, true)}</label>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', borderRadius: 12, background: '#20252C', padding: '10px 14px', fontSize: 13, color: 'var(--ink-2)' }}>
        <span>Calculé par l’appli : <strong>{formatCents(computed)}</strong></span>
        <span>Écart : <strong style={{ color: gap ? 'var(--yellow)' : 'var(--green)' }}>{gap ? signedCents(gap) : formatCents(0)}</strong></span>
      </div>
      <Buttons msg={target === null ? 'Montant illisible' : ''} onClose={onClose} onSave={save} label="Ajuster" />
    </Modal>
  )
}
