const { app, BrowserWindow, Menu, protocol, session } = require('electron')
const { readFile } = require('node:fs/promises')
const path = require('node:path')
const { loadGame, stageUpdate } = require('./updates.cjs')
const bundled = require('./Blackridge.json')

const url = 'blackridge://game/'
protocol.registerSchemesAsPrivileged([
  { scheme: 'blackridge', privileges: { standard: true, secure: true } },
])

// Keep one writer for campaign saves and the update cache.
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (win?.isMinimized()) win.restore()
    win?.focus()
  })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(start)
}

async function start() {
  const dir = path.join(app.getPath('userData'), 'updates')
  const game = await loadGame(dir, bundled)
  game.html ??= await readFile(path.join(__dirname, 'Blackridge.html'))

  // Keep the same storage origin across upgrades and never load remote pages.
  protocol.handle('blackridge', (request) => {
    // Playground uses #playground and leaves a trailing # on returning.
    // Both fragments still request the same bundled document on reload.
    if (request.url.split('#', 1)[0] !== url) return new Response(null, { status: 404 })
    return new Response(game.html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; base-uri 'none'; form-action 'none'",
      },
    })
  })
  session.defaultSession.setPermissionRequestHandler((_, __, respond) => respond(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  Menu.setApplicationMenu(
    process.platform === 'darwin'
      ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
      : null,
  )
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    useContentSize: true,
    backgroundColor: '#07110d',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.maximize()
  await win.loadURL(url)
  // Never replace a running campaign. A verified download is used on next launch.
  stageUpdate(dir, game).catch((error) => console.warn('Update skipped', error.message))
}
