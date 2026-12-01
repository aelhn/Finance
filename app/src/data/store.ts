// État de l'appli : données chargées, enregistrement automatique, rechargement si le fichier change dehors.
import { create } from 'zustand'
import { defaultData, parseData, serialize, type Data } from './schema'
import { demoData } from './demo'

type State = {
  data: Data | null
  filePath: string | null
  error: string | null // fichier invalide : affiché, lecture seule, jamais écrasé
  load: () => Promise<void>
  update: (fn: (d: Data) => Data) => void
}

let saveTimer: ReturnType<typeof setTimeout> | undefined

export const useStore = create<State>((set, get) => ({
  data: null,
  filePath: null,
  error: null,

  load: async () => {
    const api = window.finance
    if (!api) { set({ data: demoData() }); return } // aperçu navigateur, captures : données inventées, en mémoire
    const { path, text } = await api.load()
    if (text === null) {
      // Fichier neuf : vide pour l'appli installée, données inventées pour le fichier de dev.
      const data = import.meta.env.DEV ? demoData() : defaultData()
      await api.save(serialize(data))
      set({ data, filePath: path })
    } else {
      const r = parseData(text)
      set(r.ok ? { data: r.data, filePath: path, error: null } : { data: null, filePath: path, error: r.error })
    }
    api.onExternalChange((t) => {
      const r = parseData(t)
      set(r.ok ? { data: r.data, error: null } : { error: r.error })
    })
  },

  // Modifications regroupées : une écriture 300 ms après la dernière.
  update: (fn) => {
    const { data, error } = get()
    if (!data || error) return
    const next = fn(data)
    set({ data: next })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      let text: string
      try { text = serialize(next) } catch (e) { set({ error: `Enregistrement refusé (données invalides) : ${(e as Error).message}` }); return }
      window.finance?.save(text)
    }, 300)
  },
}))
