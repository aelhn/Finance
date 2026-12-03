// Contrat du fichier finance-data.json (cahier des charges, 8.2). Une seule source pour les types et la validation.
// Tout changement ici = changement de schéma : demander d'abord, monter `version` et écrire la migration.
// Pensé pour devenir des tables Supabase : une collection = une table, ids texte, liens par id, rien d'imbriqué en profondeur.
import { z } from 'zod'

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date AAAA-MM-JJ attendue')
const Month = z.string().regex(/^\d{4}-\d{2}$/, 'mois AAAA-MM attendu')
const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'couleur #RRVVBB attendue')
const Cents = z.number().int('montant en centimes entiers attendu')
const Rate = z.number().min(0).max(1) // 0.212 = 21,2 %
const Id = z.string().min(1)

const Volet = z.enum(['perso', 'business', 'invest'])

const Category = z.object({
  id: Id,
  name: z.string().min(1),
  kind: z.enum(['expense', 'income']),
  group: z.enum(['essential', 'wants', 'savings']).optional(), // Budget : Essentiel / Envies / Épargne (dépenses seulement)
  volet: Volet,
  color: Color,
  archived: z.boolean(),
})

// Cahier 4.1 : le type dit comment le compte compte dans le capital.
const Account = z.object({
  id: Id,
  name: z.string().min(1),
  type: z.enum(['checking', 'card_deferred', 'savings', 'investment', 'shares', 'shared', 'debt']),
  institution: z.string().optional(),
  mask: z.string().regex(/^\d{3}$/, '3 derniers chiffres attendus').optional(), // affiché « ···412 » ; jamais le numéro complet
  openingBalanceCents: Cents,
  openingDate: Day,
  openedOn: Day.optional(), // ouverture du plan (PEA : règle des 5 ans)
  rate: Rate.optional(), // placement à taux fixe (PEL)
  archived: z.boolean(),
}) // l'ordre du tableau = l'ordre d'affichage (« Réorganiser »)

// Cahier 4.2 : dépense, revenu ou virement (deux lignes de même transferId, neutres pour le capital).
const Operation = z.object({
  id: Id,
  date: Day,
  budgetMonth: Month.optional(), // forcé à la main ; sinon calculé (salaire de fin de mois = mois suivant)
  accountId: Id,
  kind: z.enum(['expense', 'income', 'transfer']),
  amountCents: Cents, // signé : − sortie du compte, + entrée
  categoryId: Id.optional(),
  volet: Volet,
  label: z.string(),
  note: z.string().optional(),
  status: z.enum(['planned', 'done']), // planned = « à confirmer »
  source: z.enum(['manual', 'import', 'recurring']),
  sourceRef: z.string().optional(), // identifiant de la ligne dans le relevé (doublons)
  importId: Id.optional(),
  transferId: Id.optional(),
  // Dépense partagée (Tricount) : la part de l'autre, en centimes positifs, va en créance sur ce compte `shared`.
  shareAccountId: Id.optional(),
  shareCents: Cents.nonnegative().optional(),
  recurringId: Id.optional(),
  debtId: Id.optional(),
  saleId: Id.optional(),
  tradeId: Id.optional(),
  urssafPeriodId: Id.optional(),
})

const Recurring = z.object({
  id: Id,
  label: z.string().min(1),
  amountCents: Cents,
  categoryId: Id,
  accountId: Id,
  volet: Volet,
  day: z.number().int().min(1).max(31),
  frequency: z.enum(['monthly', 'quarterly', 'yearly']),
  months: z.array(z.number().int().min(1).max(12)).optional(), // mois concernés (trimestriel, annuel)
  active: z.boolean(),
  start: Month.optional(),
  end: Month.optional(),
})

const Budget = z.object({ id: Id, month: Month, categoryId: Id, amountCents: Cents.nonnegative() })

// Prêt (reçu ou accordé) : son solde vit sur un compte `debt` (virements). Paiement en N fois : pas de compte, chaque
// prélèvement est une dépense rattachée (debtId) et le reste dû = total − prélèvements (cahier 4.3).
const Debt = z.object({
  id: Id,
  kind: z.enum(['loan', 'installments']),
  label: z.string().min(1),
  counterparty: z.string(),
  accountId: Id.optional(),
  totalCents: Cents.nonnegative(),
  installments: z.number().int().positive().optional(),
  installmentCents: Cents.nonnegative().optional(),
  startDate: Day,
  categoryId: Id.optional(), // catégorie de l'achat (paiement en N fois)
  closedOn: Day.optional(),
  archived: z.boolean(),
})

const Sale = z.object({
  id: Id,
  date: Day,
  label: z.string().min(1),
  channel: z.string(),
  amountCents: Cents,
  declared: z.enum(['yes', 'no', 'unsure']),
  note: z.string().optional(),
  invoiceId: Id.optional(),
})

const Invoice = z.object({
  id: Id,
  number: z.string().min(1),
  date: Day,
  client: z.string().optional(),
  amountCents: Cents,
  file: z.string(), // nom du PDF dans pieces\
  paidOn: Day.optional(),
})

const UrssafPeriod = z.object({
  id: Id,
  start: Day,
  end: Day,
  dueDate: Day,
  revenueCents: Cents.optional(), // figé à la déclaration
  rate: Rate,
  dueCents: Cents.nonnegative(),
  paidCents: Cents.nonnegative().optional(),
  paidOn: Day.optional(),
})

const ImportBatch = z.object({
  id: Id,
  source: z.enum(['ca_csv', 'ca_pdf', 'paypal', 'tricount', 'fortuneo']),
  file: z.string(), // nom du fichier seulement ; le relevé lui-même n'est jamais conservé
  importedAt: z.string(),
  lineCount: z.number().int().nonnegative(),
})

const Rule = z.object({
  id: Id,
  pattern: z.string().min(1), // « contient »
  label: z.string().optional(),
  categoryId: Id,
  accountId: Id.optional(),
})

const Asset = z.object({
  id: Id,
  name: z.string().min(1),
  isin: z.string().optional(),
  ticker: z.string().optional(),
  kind: z.enum(['etf', 'stock', 'fixed_rate']),
  accountId: Id,
  indexId: Id.optional(), // indice suivi pour la Tendance
  monthlyTargetCents: Cents.nonnegative().optional(), // versement visé
  color: Color.optional(),
})

const fourDecimals = (n: number) => Math.abs(n * 1e4 - Math.round(n * 1e4)) < 1e-6
const Trade = z.object({
  id: Id,
  date: Day,
  assetId: Id,
  side: z.enum(['buy', 'sell']),
  quantity: z.number().positive(),
  unitPrice: z.number().positive().refine(fourDecimals, '4 décimales au plus'),
  feesCents: Cents.nonnegative(),
  ref: z.string().optional(), // référence de l'avis d'opéré (doublons)
})

const Price = z.object({
  assetId: Id,
  date: Day,
  close: z.number().positive(),
  source: z.enum(['api', 'manual']), // manual l'emporte
})

// Indice de la simulation : téléchargé et calculé, jamais codé en dur (cahier 11).
const MarketIndex = z.object({
  id: Id,
  name: z.string().min(1),
  ticker: z.string().optional(),
  proxyTicker: z.string().optional(),
  cache: z.object({ annualReturn: z.number(), from: Month, to: Month, fetchedAt: z.string() }).optional(),
})

const Settings = z.object({
  holderName: z.string(), // nom du titulaire sur les relevés (virements internes)
  tricountName: z.string(), // mon nom dans les exports Tricount
  categories: z.array(Category),
  channels: z.array(z.string()),
  intermediaries: z.array(z.string()),
  entry: z.object({
    linkMode: z.enum(['propose', 'auto']),
    recurringOnNewMonth: z.boolean(),
    autocomplete: z.boolean(),
    duplicateCheck: z.boolean(),
    pricesOnLaunch: z.boolean(),
    defaultSharePct: z.number().min(0).max(100),
  }),
  urssaf: z.object({
    rates: z.array(z.object({ from: Day, bic: Rate, vl: Rate })).min(1),
    periodicity: z.array(z.object({ from: Day, period: z.enum(['quarter', 'month']) })).min(1),
  }),
  tax: z.object({ peaSocialRate: Rate, pfuIncomeRate: Rate, deductFromTheoretical: z.boolean() }),
  simulation: z.object({ scenarios: z.object({ prudent: z.number(), median: z.number(), optimistic: z.number() }) }),
  indices: z.array(MarketIndex),
})

const DataSchema = z.object({
  version: z.literal(1),
  settings: Settings,
  accounts: z.array(Account),
  operations: z.array(Operation),
  recurrings: z.array(Recurring),
  budgets: z.array(Budget),
  debts: z.array(Debt),
  sales: z.array(Sale),
  invoices: z.array(Invoice),
  urssafPeriods: z.array(UrssafPeriod),
  imports: z.array(ImportBatch),
  rules: z.array(Rule),
  assets: z.array(Asset),
  trades: z.array(Trade),
  prices: z.array(Price),
}).superRefine((d, ctx) => {
  // Cohérence que zod ne voit pas champ par champ : liens vers des éléments qui existent, virements complets.
  const ids = (xs: { id: string }[]) => new Set(xs.map((x) => x.id))
  const accounts = ids(d.accounts), categories = ids(d.settings.categories), assets = ids(d.assets)
  const shared = new Set(d.accounts.filter((a) => a.type === 'shared').map((a) => a.id))
  const check = (ok: boolean, path: (string | number)[], message: string) => { if (!ok) ctx.addIssue({ code: 'custom', path, message }) }
  const known = (set: Set<string>, id: string | undefined, path: (string | number)[], what: string) =>
    check(id === undefined || set.has(id), path, `${what} inconnu « ${id} »`)

  const pairs = new Map<string, number[]>()
  d.operations.forEach((o, i) => {
    known(accounts, o.accountId, ['operations', i, 'accountId'], 'compte')
    known(categories, o.categoryId, ['operations', i, 'categoryId'], 'catégorie')
    check((o.kind === 'transfer') === (o.transferId !== undefined), ['operations', i, 'transferId'], 'un virement a un transferId, et seulement lui')
    if (o.transferId) pairs.set(o.transferId, [...(pairs.get(o.transferId) ?? []), i])
    check((o.shareAccountId === undefined) === (o.shareCents === undefined), ['operations', i, 'shareCents'], 'partage incomplet')
    check(o.shareAccountId === undefined || shared.has(o.shareAccountId), ['operations', i, 'shareAccountId'], 'le partage va sur un compte Tricount')
  })
  for (const [t, [a, b, ...rest]] of pairs) {
    const ok = b !== undefined && rest.length === 0 && d.operations[a].amountCents + d.operations[b].amountCents === 0
      && d.operations[a].accountId !== d.operations[b].accountId
    check(ok, ['operations', a, 'transferId'], `virement « ${t} » : il faut deux lignes opposées sur deux comptes`)
  }
  d.recurrings.forEach((r, i) => { known(accounts, r.accountId, ['recurrings', i, 'accountId'], 'compte'); known(categories, r.categoryId, ['recurrings', i, 'categoryId'], 'catégorie') })
  d.budgets.forEach((b, i) => known(categories, b.categoryId, ['budgets', i, 'categoryId'], 'catégorie'))
  d.debts.forEach((x, i) => known(accounts, x.accountId, ['debts', i, 'accountId'], 'compte'))
  d.assets.forEach((x, i) => known(accounts, x.accountId, ['assets', i, 'accountId'], 'compte'))
  d.trades.forEach((x, i) => known(assets, x.assetId, ['trades', i, 'assetId'], 'titre'))
  d.prices.forEach((x, i) => known(assets, x.assetId, ['prices', i, 'assetId'], 'titre'))
})

export type Data = z.infer<typeof DataSchema>
export type Category = z.infer<typeof Category>
export type Account = z.infer<typeof Account>
export type Operation = z.infer<typeof Operation>
export type Recurring = z.infer<typeof Recurring>
export type Debt = z.infer<typeof Debt>
export type Sale = z.infer<typeof Sale>
export type Asset = z.infer<typeof Asset>
export type Trade = z.infer<typeof Trade>
export type Volet = z.infer<typeof Volet>

export const uid = () => crypto.randomUUID()

// Catégories de départ (maquette Paramètres), modifiables ensuite.
const cat = (name: string, kind: Category['kind'], color: string, group?: Category['group'], volet: Volet = 'perso'): Category =>
  ({ id: uid(), name, kind, ...(group && { group }), volet, color, archived: false })
const defaultCategories = (): Category[] => [
  cat('Charges', 'expense', '#6FA3D9', 'essential'),
  cat('Courses', 'expense', '#7FCB9A', 'essential'),
  cat('Transport', 'expense', '#A9C9EC', 'essential'),
  cat('Santé', 'expense', '#5FC4B8', 'essential'),
  cat('Plaisir', 'expense', '#E6C36E', 'wants'),
  cat('Resto / Bar', 'expense', '#F0A060', 'wants'),
  cat('Abonnements', 'expense', '#C9A0DC', 'wants'),
  cat('Imprévu', 'expense', '#F0A08A', 'wants'),
  cat('Épargne', 'expense', '#7FCB9A', 'savings'),
  cat('Investissement', 'expense', '#5FC4B8', 'savings', 'invest'),
  cat('Frais', 'expense', '#939CA8'),
  cat('Urssaf', 'expense', '#C9A0DC', undefined, 'business'),
  cat('Salaire', 'income', '#7FCB9A'),
  cat('Ventes 3D', 'income', '#C9A0DC', undefined, 'business'),
  cat('Remboursement', 'income', '#A9C9EC'),
  cat('Intérêts', 'income', '#5FC4B8'),
]

// Fichier neuf : aucune donnée personnelle (titulaire et nom Tricount à régler dans Paramètres).
export function defaultData(): Data {
  return {
    version: 1,
    settings: {
      holderName: '',
      tricountName: '',
      categories: defaultCategories(),
      channels: ['Discord', 'Instagram', 'Cults3D', 'PayPal'],
      intermediaries: ['SUMUP *', 'SQ *', 'PAYPAL *', 'GOCARDLESS', 'ZETTLE', 'STRIPE', 'LYDIA'],
      entry: { linkMode: 'propose', recurringOnNewMonth: true, autocomplete: true, duplicateCheck: true, pricesOnLaunch: true, defaultSharePct: 50 },
      urssaf: { rates: [{ from: '2025-01-01', bic: 0.212, vl: 0.017 }], periodicity: [{ from: '2025-01-01', period: 'quarter' }] },
      tax: { peaSocialRate: 0.186, pfuIncomeRate: 0.128, deductFromTheoretical: true },
      simulation: { scenarios: { prudent: 0.03, median: 0.06, optimistic: 0.08 } },
      // Indices de la Tendance : codes de la source (dividendes réinvestis si possible), rendements téléchargés, jamais en dur.
      indices: [['MSCI World', 'IWDA.AS'], ['S&P 500', '^SP500TR'], ['Nasdaq-100', 'CNDX.L'], ['Euro Stoxx 50', 'SXRT.DE'], ['CAC 40', 'CAC.PA'], ['MSCI Emerging Markets', 'IEMA.L']]
        .map(([name, ticker]) => ({ id: uid(), name, ticker })),
    },
    accounts: [], operations: [], recurrings: [], budgets: [], debts: [], sales: [], invoices: [],
    urssafPeriods: [], imports: [], rules: [], assets: [], trades: [], prices: [],
  }
}

// Texte JSON → données validées, ou message d'erreur lisible (le fichier n'est alors jamais écrasé).
export function parseData(text: string): { ok: true; data: Data } | { ok: false; error: string } {
  let raw: unknown
  try { raw = JSON.parse(text) } catch (e) { return { ok: false, error: `JSON illisible : ${(e as Error).message}` } }
  const r = DataSchema.safeParse(raw)
  if (r.success) return { ok: true, data: r.data }
  const i = r.error.issues[0]
  return { ok: false, error: `${i.path.join('.') || '(racine)'} : ${i.message}` }
}

// Données → texte du fichier, indenté 2 espaces. Repasser par le schéma garantit l'ordre des clés et
// qu'aucune donnée invalide n'est jamais écrite (exception).
export const serialize = (d: Data) => JSON.stringify(DataSchema.parse(d), null, 2) + '\n'
