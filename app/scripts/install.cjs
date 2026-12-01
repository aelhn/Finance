// Après build:exe : copie l'appli (release/win-unpacked) dans <dossier>\programme\ et recrée le raccourci du bureau.
// Dossier : FINANCE_HOME, sinon E:\Finance. Seul programme\ est remplacé : jamais finance-data.json, backups\, pieces\,
// exports\ ni .env. Aucune donnée de dev n'est copiée.
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const home = path.resolve(process.env.FINANCE_HOME || 'E:/Finance')
const prog = path.join(home, 'programme')
const exe = path.join(prog, 'Finance.exe')
try {
  fs.rmSync(prog, { recursive: true, force: true })
  fs.cpSync(path.join(__dirname, '..', 'release', 'win-unpacked'), prog, { recursive: true })
} catch (e) { console.error(`Copie impossible (Finance est ouvert ?) : ${e.message}`); process.exit(1) }
console.log(`Appli : ${exe}`)
if (!fs.existsSync(path.join(home, 'finance-data.json'))) console.log(`Pas encore de données dans ${home} : l'appli créera un fichier vide au premier lancement.`)

const ps = (cmd) => execFileSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf8' }).trim()
const lnk = path.join(ps("[Environment]::GetFolderPath('Desktop')"), 'Finance.lnk')
ps(`$s = (New-Object -ComObject WScript.Shell).CreateShortcut('${lnk}'); $s.TargetPath = '${exe}'; $s.WorkingDirectory = '${home}'; $s.Save()`)
console.log(`Raccourci : ${lnk}`)
