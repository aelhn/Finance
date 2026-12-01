// Crédit Agricole · relevés PDF (historique avant l'année glissante, cahier 6.6 bis). Un relevé contient une ou plusieurs
// sections : le compte (ancien solde, opérations, nouveau solde) et, pour le compte chèque, le détail de la carte à débit
// différé (achats du mois, « Montant prélevé »). Débit ou crédit : d'après la position du montant sous les en-têtes.
// Contrôles obligatoires : ancien solde + crédits − débits = nouveau solde, totaux du relevé, montant prélevé de la carte.
import { amount, check, dmy, frenchDate, lineText, type Parsed, type PdfLine, type RawLine } from './common'

const AMOUNT = /^\d{1,3}(?: \d{3})*,\d\d$/
const DAY = /^\d\d\.\d\d$/
const SECTION = /^(?:Monsieur|Madame|Mme|Mr|M\.?)\s.*? - (.+?) n° ([\dx*]+)( \(suite\))?$/i
const STOP = /^(Solde au|Total des opérations|Nouveau solde|Ancien solde|Montant prélevé|Page \d|Le cumul|Pour information)/

type Section = {
  key: string; kind: 'bank' | 'card'; name: string
  old?: { date: string; cents: number }; closing?: { date: string; cents: number }
  totals?: { debit: number; credit: number }; debited?: number
  debit: number; credit: number
}

export function parseCaPdf(rawPages: PdfLine[][]): Parsed {
  const out: Parsed = { source: 'ca_pdf', accounts: [], lines: [], balances: [], checks: [] }
  // Les codes imprimés dans la marge gauche (x < 12) se collent parfois au début d'une ligne : écartés.
  const pages = rawPages.map((p) => p.map((l) => ({ ...l, items: l.items.filter((i) => i.x >= 12) })).filter((l) => l.items.length))
  const all = pages.flat()
  const arrete = all.map(lineText).find((t) => /Date d'arrêté/.test(t))
  if (!arrete) return { ...out, checks: [{ label: 'Format', ok: false, detail: 'relevé Crédit Agricole non reconnu (date d’arrêté absente)' }] }
  const end = frenchDate(arrete)
  const year = (ddmm: string) => (Number(ddmm.slice(3)) > Number(end.slice(5, 7)) ? Number(end.slice(0, 4)) - 1 : Number(end.slice(0, 4)))
  const day = (ddmm: string) => `${year(ddmm)}-${ddmm.slice(3)}-${ddmm.slice(0, 2)}`
  const lastAmount = (l: PdfLine) => [...l.items].reverse().find((i) => AMOUNT.test(i.str))

  const sections: Section[] = []
  let section: Section | null = null, split = 478, current: RawLine | null, details = 0
  for (const page of pages) {
    current = null
    for (const l of page) {
      const text = lineText(l)
      const strs = l.items.map((i) => i.str)
      if (strs.includes('Débit') && strs.includes('Crédit')) {
        split = (l.items.find((i) => i.str === 'Débit')!.x + l.items.find((i) => i.str === 'Crédit')!.x) / 2
        continue
      }
      const sec = l.items[0]?.x < 40 ? SECTION.exec(l.items[0].str) : null
      if (sec) {
        if (!sec[3]) {
          const card = /x/i.test(sec[2]) || /visa|mastercard|carte/i.test(sec[1])
          section = { key: card ? 'card' : sec[2].slice(-3), kind: card ? 'card' : 'bank', name: sec[1], debit: 0, credit: 0 }
          sections.push(section)
          if (!out.accounts.some((a) => a.key === section!.key)) out.accounts.push({ key: section.key, kind: section.kind, name: section.name, ...(card ? {} : { mask: section.key }) })
        }
        current = null
        continue
      }
      if (!section) continue
      const bal = /^(Ancien|Nouveau) solde (créditeur|débiteur) au (\d\d\.\d\d\.\d{4})/.exec(text)
      const amt = lastAmount(l)
      if (bal && amt) {
        const v = { date: dmy(bal[3]), cents: (bal[2] === 'débiteur' ? -1 : 1) * amount(amt.str) }
        if (bal[1] === 'Ancien') section.old = v
        else section.closing = v
        current = null
        continue
      }
      if (/^Total des opérations/.test(text)) {
        const sum = (side: (x: number) => boolean) => l.items.filter((i) => AMOUNT.test(i.str) && side(i.x)).reduce((t, i) => t + amount(i.str), 0)
        section.totals = { debit: sum((x) => x < split), credit: sum((x) => x >= split) }
        current = null
        continue
      }
      const prel = /^Montant prélevé au (\d\d\.\d\d\.\d{4})/.exec(text)
      if (prel && amt) { section.debited = amount(amt.str); current = null; continue }

      // Opération : date à gauche ; sur un compte, toujours suivie de la date de valeur (une ligne de frais annoncés
      // pour plus tard, « Total des frais débité le … », n'en a pas et n'est pas une opération du relevé).
      const valueDate = DAY.test(l.items[1]?.str ?? '')
      if (DAY.test(l.items[0]?.str ?? '') && l.items[0].x < 40 && amt && (section.kind === 'card' || valueDate)) {
        const label = l.items.slice(1).filter((i) => i !== amt && !(DAY.test(i.str) && i.x < 70)).map((i) => i.str).join(' ')
        const cents = amt.x < split ? -amount(amt.str) : amount(amt.str)
        if (cents < 0) section.debit -= cents
        else section.credit += cents
        current = { accountKey: section.key, date: day(l.items[0].str), amountCents: cents, raw: label }
        if (/D[ée]penses carte/i.test(label)) current.hint = 'card_settlement'
        else if (/paypal/i.test(label)) current.hint = cents < 0 ? 'paypal_topup' : 'paypal_withdrawal'
        out.lines.push(current)
        details = 0
        continue
      }
      // Lignes de détail sous une opération (références, motif du virement).
      if (current && details < 3 && l.items[0]?.x >= 70 && !STOP.test(text)) {
        current.details = current.details ? `${current.details} ${text}` : text
        details++
      } else current = null
    }
  }

  for (const s of sections) {
    if (s.kind === 'bank') {
      if (!s.old || !s.closing) { out.checks.push({ label: `${s.name} : soldes`, ok: false, detail: 'ancien ou nouveau solde introuvable' }); continue }
      out.checks.push(check(`${s.name} : ancien solde + crédits − débits = nouveau solde`, s.closing.cents, s.old.cents + s.credit - s.debit))
      if (s.totals) out.checks.push(check(`${s.name} : total des débits`, s.totals.debit, s.debit), check(`${s.name} : total des crédits`, s.totals.credit, s.credit))
      out.balances.push({ accountKey: s.key, ...s.old }, { accountKey: s.key, ...s.closing })
    } else {
      if (s.debited === undefined) out.checks.push({ label: `${s.name} : montant prélevé`, ok: false, detail: 'introuvable' })
      else out.checks.push(check(`${s.name} : achats = montant prélevé`, s.debited, s.debit - s.credit))
    }
  }
  if (!sections.length) out.checks.push({ label: 'Format', ok: false, detail: 'aucune section de compte reconnue' })
  return out
}
