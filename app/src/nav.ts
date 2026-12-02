// Navigation entre écrans (pas de routeur : un état suffit). ?page=… sert aux captures.
import { create } from 'zustand'

export type Page = 'accueil' | 'operations' | 'budget' | 'recurrents' | 'entreprise' | 'investissement' | 'capital' | 'dettes' | 'comptes' | 'parametres'

const q = new URLSearchParams(location.search)
const pad = (n: number) => String(n).padStart(2, '0')
export const currentMonth = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }

export const useNav = create<{
  page: Page; month: string
  focusOp: { id: string; complete: boolean } | null // opération à ouvrir en arrivant sur Opérations (cloche)
  go: (page: Page) => void; setMonth: (m: string) => void
  openOp: (id: string, month: string, complete: boolean) => void; clearFocus: () => void
}>((set) => ({
  page: (q.get('page') as Page) ?? (localStorage.getItem('fin-page') as Page) ?? 'operations',
  month: q.get('month') ?? currentMonth(), // mois affiché, partagé entre Opérations et Budget
  focusOp: null,
  go: (page) => { localStorage.setItem('fin-page', page); set({ page }) },
  setMonth: (month) => set({ month }),
  openOp: (id, month, complete) => { localStorage.setItem('fin-page', 'operations'); set({ page: 'operations', month, focusOp: { id, complete } }) },
  clearFocus: () => set({ focusOp: null }),
}))
