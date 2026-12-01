import { describe, expect, it } from 'vitest'
import { defaultData, parseData, serialize, type Data, type Operation } from './schema'
import { demoData } from './demo'

const raw = (d: unknown) => JSON.stringify(d) // sans validation, pour fabriquer des fichiers invalides
const errorOf = (d: unknown) => { const r = parseData(raw(d)); return r.ok ? null : r.error }
// Copie modifiable des données de démo, avec une opération retouchée.
function withOp(fn: (o: Operation, d: Data) => void, index = 0): Data {
  const d = structuredClone(demoData(new Date(2026, 10, 15)))
  fn(d.operations[index], d)
  return d
}

describe('schéma', () => {
  it('le fichier de départ est valide, sans donnée personnelle, et survit à un aller-retour', () => {
    const d = defaultData()
    const r = parseData(serialize(d))
    expect(r.ok && r.data).toEqual(d)
    expect(d.accounts).toEqual([])
    expect(d.operations).toEqual([])
    expect([d.settings.holderName, d.settings.tricountName]).toEqual(['', ''])
  })

  it('les données de démo sont valides', () => {
    const d = demoData(new Date(2026, 10, 15))
    expect(parseData(serialize(d))).toEqual({ ok: true, data: d })
  })

  it('refuse un JSON cassé, une version inconnue ou une collection manquante', () => {
    expect(parseData('{').ok).toBe(false)
    expect(errorOf({ ...defaultData(), version: 2 })).toMatch(/^version/)
    const noOps: Partial<Data> = defaultData()
    delete noOps.operations
    expect(errorOf(noOps)).toMatch(/^operations/)
  })

  it('refuse les montants non entiers, dates et couleurs mal formées', () => {
    expect(errorOf(withOp((o) => { o.amountCents = 12.5 }))).toMatch(/operations\.0\.amountCents : montant en centimes/)
    expect(errorOf(withOp((o) => { o.date = '15/11/2026' }))).toMatch(/date AAAA-MM-JJ/)
    const d = defaultData()
    d.settings.categories[0].color = 'bleu'
    expect(errorOf(d)).toMatch(/couleur/)
  })

  it('refuse un numéro de compte qui n’est pas masqué', () => {
    const d = demoData()
    d.accounts[0].mask = '23127825'
    expect(errorOf(d)).toMatch(/3 derniers chiffres/)
  })

  it('refuse un lien vers un compte ou une catégorie qui n’existe pas', () => {
    expect(errorOf(withOp((o) => { o.accountId = 'fantome' }))).toMatch(/compte inconnu « fantome »/)
    expect(errorOf(withOp((o) => { o.categoryId = 'fantome' }))).toMatch(/catégorie inconnu/)
  })

  it('un virement a exactement deux lignes opposées sur deux comptes', () => {
    const d = demoData(new Date(2026, 10, 15))
    const i = d.operations.findIndex((o) => o.kind === 'transfer')
    const bad = structuredClone(d)
    bad.operations[i].amountCents -= 1
    expect(errorOf(bad)).toMatch(/il faut deux lignes opposées/)
    const lonely = structuredClone(d)
    lonely.operations.splice(i + 1, 1)
    expect(errorOf(lonely)).toMatch(/il faut deux lignes opposées/)
    expect(errorOf(withOp((o) => { o.transferId = 'x' }))).toMatch(/transferId/) // une dépense n'a pas de transferId
  })

  it('le partage d’une dépense va sur un compte Tricount', () => {
    const d = demoData(new Date(2026, 10, 15))
    const i = d.operations.findIndex((o) => o.shareAccountId)
    d.operations[i].shareAccountId = d.accounts[0].id // compte chèque
    expect(errorOf(d)).toMatch(/compte Tricount/)
  })

  it('un cours d’achat a au plus 4 décimales', () => {
    const d = demoData()
    d.trades[0].unitPrice = 5.12345
    expect(errorOf(d)).toMatch(/4 décimales/)
    d.trades[0].unitPrice = 5.1234
    expect(errorOf(d)).toBeNull()
  })

  it('écrit les clés dans l’ordre du schéma et n’écrit jamais des données invalides', () => {
    const d = defaultData()
    const text = serialize(Object.fromEntries(Object.entries(d).reverse()) as Data) // clés à l'envers en mémoire
    expect(text.indexOf('"version"')).toBeLessThan(text.indexOf('"settings"'))
    expect(text.indexOf('"trades"')).toBeLessThan(text.indexOf('"prices"'))
    expect(() => serialize(withOp((o) => { o.amountCents = 1.5 }))).toThrow()
  })
})
