// Processus principal : fenêtre unique + fichier de données (lecture, écriture atomique, sauvegarde du jour, surveillance).
// Repris de Workflow / Career (electron/main.cjs).
const { app, BrowserWindow, ipcMain, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

// Une seule instance : relancer l'exe ramène la fenêtre déjà ouverte au premier plan.
if (!app.requestSingleInstanceLock()) app.exit(0)

// Appli installée : programme dans <dossier>\programme\, données dans <dossier> (E:\Finance).
// En dev : %APPDATA%\finance\dev-data (données inventées seulement), jamais le dépôt. FINANCE_DATA_DIR (dev seulement) : un
// autre dossier, par exemple une copie temporaire des vraies données pour un essai ; jamais E:\Finance lui-même.
const dataDir = app.isPackaged ? path.dirname(path.dirname(process.execPath)) : process.env.FINANCE_DATA_DIR || path.join(app.getPath('userData'), 'dev-data')
const DATA_NAME = 'finance-data.json'
const dataFile = path.join(dataDir, DATA_NAME)
const backupDir = path.join(dataDir, 'backups')

const pad = (n) => String(n).padStart(2, '0')
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

let lastWritten = null
let win = null

// Écriture atomique : fichier temporaire puis renommage (un crash ne laisse jamais un JSON à moitié écrit).
function writeAtomic(text) {
  fs.mkdirSync(dataDir, { recursive: true })
  const tmp = `${dataFile}.tmp`
  fs.writeFileSync(tmp, text, 'utf8')
  fs.renameSync(tmp, dataFile)
  lastWritten = text
}

// 1 copie par jour, faite à la première ouverture du jour. Les sauvegardes ne sont jamais supprimées.
function dailyBackup() {
  if (!fs.existsSync(dataFile)) return
  const target = path.join(backupDir, `finance-data_${today()}.json`)
  if (fs.existsSync(target)) return
  fs.mkdirSync(backupDir, { recursive: true })
  fs.copyFileSync(dataFile, target)
}

ipcMain.handle('fin:load', () => {
  const text = fs.existsSync(dataFile) ? fs.readFileSync(dataFile, 'utf8') : null
  lastWritten = text
  return { path: dataFile, text }
})
// L'interface n'appelle save que sur des données validées (fichier invalide = lecture seule, jamais écrasé).
ipcMain.handle('fin:save', (_e, text) => writeAtomic(text))
ipcMain.handle('fin:openPath', (_e, p) => shell.openPath(p))

// Sauvegardes : liste, copie immédiate, restauration.
const listBackups = () => fs.existsSync(backupDir) ? fs.readdirSync(backupDir).filter((f) => /^finance-data_.*\.json$/.test(f)).sort().reverse() : []
ipcMain.handle('fin:backups', () => ({ dir: backupDir, files: listBackups() }))
ipcMain.handle('fin:backupNow', () => {
  if (!fs.existsSync(dataFile)) return null
  fs.mkdirSync(backupDir, { recursive: true })
  const d = new Date()
  const name = `finance-data_${today()}_${pad(d.getHours())}h${pad(d.getMinutes())}.json`
  fs.copyFileSync(dataFile, path.join(backupDir, name))
  return name
})
ipcMain.handle('fin:restore', (_e, name) => {
  const src = path.join(backupDir, path.basename(name))
  if (!fs.existsSync(src)) return false
  const text = fs.readFileSync(src, 'utf8')
  writeAtomic(text)
  win?.webContents.send('fin:changed', text)
  return true
})

// Pièces jointes (factures PDF) : copiées dans pieces\ à côté des données (jamais déplacées) ; « F.pdf » existe → « F (2).pdf ».
const piecesDir = path.join(dataDir, 'pieces')
function freeName(dir, name) {
  const ext = path.extname(name), base = name.slice(0, name.length - ext.length)
  let n = 1, candidate = name
  while (fs.existsSync(path.join(dir, candidate))) candidate = `${base} (${++n})${ext}`
  return candidate
}
ipcMain.handle('fin:addPiece', (_e, name, bytes) => {
  fs.mkdirSync(piecesDir, { recursive: true })
  const target = freeName(piecesDir, path.basename(String(name)))
  fs.writeFileSync(path.join(piecesDir, target), Buffer.from(bytes), { flag: 'wx' })
  return target
})
ipcMain.handle('fin:openPiece', (_e, name) => shell.openPath(path.join(piecesDir, path.basename(String(name)))))

// Cours et indices (cahier 11) : Yahoo Finance, gratuit et sans clé, appelé seulement d'ici (jamais de l'interface).
// Seul le code du titre ou de l'indice est envoyé. Second serveur de Yahoo en repli ; en cas d'échec, l'interface garde
// le dernier cours connu (et la saisie manuelle) : aucune valeur n'est jamais inventée.
ipcMain.handle('fin:quotes', async (_e, ticker, range, interval) => {
  if (!/^[\w.^=-]{1,20}$/.test(String(ticker)) || !/^(1mo|1y|5y|10y|max)$/.test(range) || !/^(1d|1mo)$/.test(interval)) throw new Error('requête de cours refusée')
  let last
  for (const host of ['query1', 'query2']) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=${range}&interval=${interval}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) })
      const j = await r.json()
      const res = j?.chart?.result?.[0]
      if (!res?.timestamp) throw new Error(j?.chart?.error?.description || `HTTP ${r.status}`)
      const closes = res.indicators?.adjclose?.[0]?.adjclose ?? res.indicators.quote[0].close
      const points = res.timestamp.map((t, i) => [new Date((t + (res.meta.gmtoffset ?? 0)) * 1000).toISOString().slice(0, 10), closes[i]]).filter(([, c]) => typeof c === 'number')
      return { source: `Yahoo Finance (${host})`, currency: res.meta.currency ?? null, points }
    } catch (e) { last = e }
  }
  throw new Error(`cours indisponible pour ${ticker} : ${last?.message ?? 'erreur'}`)
})

// Fichier modifié de l'extérieur (Claude, édition à la main) → l'écran recharge.
function watchData() {
  fs.mkdirSync(dataDir, { recursive: true })
  let timer = null
  fs.watch(dataDir, (_event, name) => {
    if (name !== DATA_NAME) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (!fs.existsSync(dataFile)) return
      const text = fs.readFileSync(dataFile, 'utf8')
      if (text !== lastWritten && win) { lastWritten = text; win.webContents.send('fin:changed', text) }
    }, 200)
  })
}

function createWindow() {
  win = new BrowserWindow({
    width: 1920, height: 1080, minWidth: 1280, minHeight: 720,
    backgroundColor: '#111418', autoHideMenuBar: true, show: false, icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  })
  win.once('ready-to-show', () => { win.maximize(); win.show() })
  if (!app.isPackaged && process.argv.includes('--dev')) win.loadURL('http://localhost:5173')
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
}

app.on('second-instance', () => {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.focus()
})
app.whenReady().then(() => {
  dailyBackup()
  watchData()
  createWindow()
})
app.on('window-all-closed', () => app.quit())
