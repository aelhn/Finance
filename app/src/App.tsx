import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useStore } from './data/store'
import { useNav, type Page } from './nav'
import PendingBell from './Pending'
import { Deferred, Skeleton } from './ui'
import { fetchQuotes } from './data/quotes'
import { isoDay } from './data/demo'

// Chaque écran est chargé à la demande.
const Operations = lazy(() => import('./pages/Operations'))
const Accounts = lazy(() => import('./pages/Accounts'))
const Recurrents = lazy(() => import('./pages/Recurrents'))
const Budget = lazy(() => import('./pages/Budget'))
const Debts = lazy(() => import('./pages/Debts'))
const Business = lazy(() => import('./pages/Business'))
const Invest = lazy(() => import('./pages/Invest'))
const Capital = lazy(() => import('./pages/Capital'))
const Home = lazy(() => import('./pages/Home'))
const Settings = lazy(() => import('./pages/Settings'))

const NAV: { id: Page; label: string }[] = [
  { id: 'accueil', label: 'Accueil' }, { id: 'operations', label: 'Opérations' }, { id: 'budget', label: 'Budget' },
  { id: 'recurrents', label: 'Récurrents' }, { id: 'entreprise', label: 'Entreprise' }, { id: 'investissement', label: 'Investissement' },
  { id: 'capital', label: 'Capital' }, { id: 'dettes', label: 'Dettes et créances' }, { id: 'comptes', label: 'Comptes' },
]
const TITLES: Record<Page, string> = { ...Object.fromEntries(NAV.map((n) => [n.id, n.label])) as Record<Page, string>, accueil: 'Vue d’ensemble', parametres: 'Paramètres' }

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(t) }, [])
  return now
}

// Même logo que l'icône de l'appli, en petit.
const Logo = () => (
  <span className="logo-mark" aria-hidden="true">
    <svg width="18" height="18" viewBox="0 0 512 512" fill="none" stroke="#1E1F21" strokeWidth="56" strokeLinecap="round" strokeLinejoin="round"><path d="M180 384V128h160M180 256h128" /></svg>
  </span>
)

export default function App() {
  const { data, error, filePath, load } = useStore()
  const { page, month, go } = useNav()
  const now = useNow()
  useEffect(() => { load() }, [load])
  // Cours et indices : une fois par lancement (réglage) ; un indice déjà calculé dans la journée n'est pas redemandé.
  // Hors ligne, on garde les derniers connus.
  const fetched = useRef(false)
  useEffect(() => {
    if (!data || fetched.current || !window.finance || !data.settings.entry.pricesOnLaunch) return
    fetched.current = true
    fetchQuotes(data, isoDay(new Date())).then(({ apply, errors }) => {
      useStore.getState().update(apply)
      if (errors.length) console.warn('Cours :', errors.join(' ; '))
    })
  }, [data])

  const item = (id: Page, label: string) => (
    <button key={id} type="button" className={page === id ? 'nav on' : 'nav'} aria-current={page === id ? 'page' : undefined} onClick={() => go(id)}>{label}</button>
  )
  return (
    <div className="shell">
      <aside className="side">
        <div className="logo"><Logo />Finance<PendingBell /></div>
        <nav className="nav-list" aria-label="Navigation">{NAV.map((n) => item(n.id, n.label))}</nav>
        <div className="side-bottom">
          <div className="dbox"><span>Date du jour</span><strong>{now.toLocaleDateString('fr-FR')}</strong></div>
          <div className="dbox"><span>Heure</span><strong>{now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</strong></div>
          {item('parametres', 'Paramètres')}
        </div>
      </aside>
      <main className="main">
        {error && (
          <div className="error" role="alert">
            <strong>Le fichier de données est invalide : il n’a pas été modifié, l’appli est en lecture seule.</strong>
            <span className="grow ell" title={error}>{error}</span>
            {filePath && <button type="button" className="pill soft" onClick={() => window.finance?.openPath(filePath.replace(/[\\/][^\\/]+$/, ''))}>Ouvrir le dossier</button>}
          </div>
        )}
        {data && (
          <Suspense fallback={<Skeleton />}>
            <Deferred key={page === 'operations' ? page : `${page} ${month}`}>
            {page === 'accueil' ? <Home /> : page === 'operations' ? <Operations /> : page === 'comptes' ? <Accounts /> : page === 'recurrents' ? <Recurrents /> : page === 'budget' ? <Budget /> : page === 'dettes' ? <Debts /> : page === 'entreprise' ? <Business /> : page === 'investissement' ? <Invest /> : page === 'capital' ? <Capital /> : page === 'parametres' ? <Settings /> : <div className="head"><h1>{TITLES[page]}</h1></div>}
            </Deferred>
          </Suspense>
        )}
      </main>
    </div>
  )
}
