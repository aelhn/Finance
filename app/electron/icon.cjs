// Génère build/icon.png (512 px, README et fenêtre) et build/icon.ico (16 à 256 px, exe et raccourci) : npm run icon
// Même recette que Workflow et Career : carré arrondi à la teinte de l'appli, lettre au trait.
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const html = `<body style="margin:0;background:transparent"><svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
<rect x="16" y="16" width="480" height="480" rx="120" fill="#6FA3D9"/>
<path d="M180 384V128h160M180 256h128" fill="none" stroke="#1E1F21" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/></svg></body>`
const SIZES = [16, 24, 32, 48, 64, 128, 256]

// ICO dont chaque image est un PNG (format accepté par Windows depuis Vista).
function toIco(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length)
  header.writeUInt16LE(1, 2) // type : icône
  header.writeUInt16LE(pngs.length, 4)
  let offset = header.length
  pngs.forEach(([size, png], i) => {
    const e = 6 + 16 * i
    header.writeUInt8(size % 256, e) // 256 s'écrit 0
    header.writeUInt8(size % 256, e + 1)
    header.writeUInt16LE(1, e + 4) // plans
    header.writeUInt16LE(32, e + 6) // bits par pixel
    header.writeUInt32LE(png.length, e + 8)
    header.writeUInt32LE(offset, e + 12)
    offset += png.length
  })
  return Buffer.concat([header, ...pngs.map(([, png]) => png)])
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 512, height: 512, show: false, transparent: true, frame: false, useContentSize: true, webPreferences: { offscreen: true } })
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
  await new Promise((r) => setTimeout(r, 500))
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 })
  const out = path.join(__dirname, '..', 'build')
  fs.mkdirSync(out, { recursive: true })
  fs.writeFileSync(path.join(out, 'icon.png'), img.toPNG())
  fs.writeFileSync(path.join(out, 'icon.ico'), toIco(SIZES.map((s) => [s, img.resize({ width: s, height: s, quality: 'best' }).toPNG()])))
  app.quit()
})
