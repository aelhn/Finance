// Cours des titres et rendement des indices (cahier 6.3, 11) : partie pure (fusion des cours, rendement annuel moyen)
// et mise à jour depuis la source (Yahoo Finance, via le processus principal), au plus une fois par jour.
import type { Data } from './schema'

/** Indices proposés par défaut, en version dividendes réinvestis quand une source gratuite existe. */
export const DEFAULT_INDICES: { name: string; ticker: string; proxy?: string }[] = [
  { name: 'MSCI World', ticker: 'IWDA.AS', proxy: 'ETF iShares Core MSCI World, capitalisant' },
  { name: 'S&P 500', ticker: '^SP500TR', proxy: 'indice dividendes réinvestis' },
  { name: 'Nasdaq-100', ticker: 'CNDX.L', proxy: 'ETF iShares Nasdaq 100, capitalisant' },
  { name: 'Euro Stoxx 50', ticker: 'SXRT.DE', proxy: 'ETF iShares Core Euro Stoxx 50, capitalisant' },
  { name: 'CAC 40', ticker: 'CAC.PA', proxy: 'ETF Amundi CAC 40, distribue ses dividendes : rendement un peu sous-estimé' },
  { name: 'MSCI Emerging Markets', ticker: 'IEMA.L', proxy: 'ETF iShares MSCI EM, capitalisant' },
]

/** Complète le code de source des indices de départ qui n'en ont pas (fichiers créés avant ce réglage). */
export function withIndexTickers(d: Data): Data {
  if (d.settings.indices.every((x) => x.ticker)) return d
  return { ...d, settings: { ...d.settings, indices: d.settings.indices.map((x) => (x.ticker ? x : { ...x, ticker: DEFAULT_INDICES.find((y) => y.name === x.name)?.ticker })) } }
}

/** Ajoute les cours de la source sans jamais toucher à une saisie manuelle ; un cours de la source du même jour est remplacé. */
export function mergePrices(d: Data, assetId: string, points: [string, number][]): Data {
  const manual = new Set(d.prices.filter((p) => p.assetId === assetId && p.source === 'manual').map((p) => p.date))
  const fresh = new Map(points.filter(([day, close]) => close > 0 && !manual.has(day)).map(([day, close]) => [day, Math.round(close * 1e4) / 1e4]))
  const kept = d.prices.filter((p) => !(p.assetId === assetId && p.source === 'api' && fresh.has(p.date)))
  return { ...d, prices: [...kept, ...[...fresh].map(([date, close]) => ({ assetId, date, close, source: 'api' as const }))] }
}

/** Rendement annuel moyen sur 10 ans (ou sur la période disponible) à partir de clôtures mensuelles :
 *  (dernière / première) ^ (1 / années) − 1. null si moins d'un an de données. */
export function annualReturn(points: [string, number][]): { annualReturn: number; from: string; to: string } | null {
  const pts = points.filter(([, c]) => c > 0).sort((a, b) => a[0].localeCompare(b[0]))
  const last = pts.at(-1)
  if (!last) return null
  const tenYearsBefore = `${Number(last[0].slice(0, 4)) - 10}${last[0].slice(4, 7)}`
  const first = pts.find(([day]) => day.slice(0, 7) >= tenYearsBefore) ?? pts[0]
  const months = (Number(last[0].slice(0, 4)) - Number(first[0].slice(0, 4))) * 12 + Number(last[0].slice(5, 7)) - Number(first[0].slice(5, 7))
  if (months < 12) return null
  return { annualReturn: Math.round((Math.pow(last[1] / first[1], 12 / months) - 1) * 1e4) / 1e4, from: first[0].slice(0, 7), to: last[0].slice(0, 7) }
}

/** Mise à jour depuis la source : cours des titres détenus, rendement des indices. Renvoie la fonction à appliquer
 *  aux données (pour ne rien écraser de ce qui a changé pendant le téléchargement) et les erreurs éventuelles.
 *  Les indices déjà téléchargés le jour même sont sautés, sauf `force` (bouton Actualiser des Paramètres). */
export async function fetchQuotes(d: Data, today: string, force = false): Promise<{ apply: (d: Data) => Data; errors: string[] }> {
  const api = window.finance
  const steps: ((d: Data) => Data)[] = [withIndexTickers]
  const errors: string[] = []
  if (!api) return { apply: (x) => x, errors: ['hors appli de bureau'] }
  for (const asset of d.assets.filter((a) => a.ticker)) {
    const first = d.trades.filter((t) => t.assetId === asset.id).map((t) => t.date).sort()[0]
    if (!first) continue
    try {
      const { points } = await api.quotes(asset.ticker!, '5y', '1d')
      steps.push((x) => mergePrices(x, asset.id, points.filter(([day]) => day >= first)))
    } catch (e) { errors.push((e as Error).message) }
  }
  for (const index of withIndexTickers(d).settings.indices.filter((x) => x.ticker)) {
    if (!force && index.cache?.fetchedAt.startsWith(today)) continue
    try {
      const { points } = await api.quotes(index.ticker!, 'max', '1mo')
      const r = annualReturn(points)
      if (r) steps.push((x) => ({ ...x, settings: { ...x.settings, indices: x.settings.indices.map((y) => (y.id === index.id ? { ...y, cache: { ...r, fetchedAt: new Date().toISOString() } } : y)) } }))
    } catch (e) { errors.push((e as Error).message) }
  }
  return { apply: (x) => steps.reduce((acc, f) => f(acc), x), errors }
}
