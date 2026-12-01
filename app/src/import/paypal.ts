// PayPal · « Relevé d'activité » CSV (cahier 6.6 bis) : UTF-8 avec BOM, séparateur « , », une ligne par mouvement et par devise.
// Un paiement en devise = 3 lignes (paiement en USD, conversion USD +, conversion EUR −) : on garde un seul mouvement, en EUR,
// au montant de la conversion. Contrôle : le solde EUR de chaque ligne = solde précédent + net.
import { amount, stripBom, check, dmy, parseCsv, type Hint, type Parsed, type RawLine } from './common'

function hintOf(description: string, cents: number): Hint | undefined {
  if (/^Virement bancaire sur le compte PayPal/i.test(description)) return 'paypal_topup'
  if (/^Retrait initié par l'utilisateur/i.test(description)) return 'paypal_withdrawal'
  if (/^Dépôt sur carte/i.test(description)) return 'card_topup'
  if (/Crédit des acheteurs/i.test(description)) return 'installment_credit'
  if (/^(Remboursement de paiement|Annulation de paiement)/i.test(description) && cents > 0) return 'refund'
  if (/ACH|^Argent à/i.test(description)) return 'review'
}

export function parsePaypal(text: string): Parsed {
  const out: Parsed = { source: 'paypal', accounts: [{ key: 'paypal', kind: 'paypal', name: 'PayPal' }], lines: [], balances: [], checks: [] }
  const [header, ...rows] = parseCsv(stripBom(text), ',').filter((r) => r.length > 1)
  const col = (name: string) => {
    const i = header?.findIndex((h) => h.trim() === name) ?? -1
    if (i < 0) throw new Error(`colonne « ${name} » absente : ce n'est pas un relevé d'activité PayPal`)
    return i
  }
  const C = { date: col('Date'), desc: col('Description'), cur: col('Devise'), fee: col('Frais'), net: col('Net'), bal: col('Solde'), id: col('Numéro de transaction'), name: col('Nom'), ref: col('Numéro de la transaction de référence') }
  const byId = new Map(rows.map((r) => [r[C.id], r]))

  let running: number | null = null, bad = 0, lastBalance: { date: string; cents: number } | null = null
  for (const r of rows) {
    if (r[C.cur] !== 'EUR') continue // les lignes en devise ne bougent pas le solde EUR ; leur libellé sert aux conversions
    const net = amount(r[C.net]), bal = amount(r[C.bal])
    if (running !== null && running + net !== bal) bad++
    running = bal
    lastBalance = { date: dmy(r[C.date]), cents: bal }

    // Conversion EUR : le mouvement réel, décrit par la ligne en devise qu'elle convertit.
    const conversion = /^Conversion de devise/i.test(r[C.desc])
    const origin = conversion ? byId.get(r[C.ref]) : r
    if (conversion && (!origin || origin[C.cur] === 'EUR')) continue // conversion EUR → devise sans paiement lié : neutre
    const o = origin!
    const desc = o[C.desc], name = o[C.name]
    const line: RawLine = {
      accountKey: 'paypal', date: dmy(o[C.date]), amountCents: net, raw: [desc, name].filter(Boolean).join(' · '),
      sourceRef: o[C.id], counterparty: name || undefined, hint: hintOf(desc, net),
    }
    const fee = r[C.fee] ? amount(r[C.fee]) : 0
    if (fee) line.feeCents = -fee
    if (o[C.ref] && line.hint === 'refund') line.details = `remboursement de ${o[C.ref]}`
    out.lines.push(line)
  }
  out.checks.push({ label: 'Solde EUR ligne après ligne', ok: bad === 0, detail: bad ? `${bad} ligne(s) ne retombent pas sur le solde affiché` : 'juste' })
  if (lastBalance) out.balances.push({ accountKey: 'paypal', ...lastBalance })
  else out.checks.push({ label: 'Format', ok: false, detail: 'aucune ligne en EUR' })
  // Contrôle global : la somme des mouvements retenus = variation du solde EUR (aucun mouvement perdu ni doublé).
  const eur = rows.filter((r) => r[C.cur] === 'EUR')
  if (eur.length) {
    const first = eur[0], variation = amount(eur.at(-1)![C.bal]) - (amount(first[C.bal]) - amount(first[C.net]))
    out.checks.push(check('Mouvements retenus = variation du solde EUR', variation, out.lines.reduce((t, l) => t + l.amountCents, 0)))
  }
  return out
}
