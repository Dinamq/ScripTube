const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { spawn, spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const path = require('node:path');

// El historial y las preferencias viven en la carpeta que creó la versión con el nombre anterior.
app.setPath('userData', path.join(app.getPath('appData'), 'scripttube'));

let backend;
let backendUrl;
let window;
let quitting = false;
const token = randomBytes(32).toString('hex');
const routes = new Set(['config', 'analyze', 'download', 'progress', 'cancel', 'open']);

function stopBackend() {
  if (!backend?.pid || backend.exitCode !== null) return;
  // kill() en Windows solo termina Python y dejaría a FFmpeg trabajando sin padre.
  spawnSync('taskkill', ['/pid', String(backend.pid), '/T', '/F'], { windowsHide: true });
}

function startBackend() {
  return new Promise((resolve, reject) => {
    const executable = app.isPackaged
      ? path.join(process.resourcesPath, 'backend', 'scripttube-backend.exe')
      : path.join(__dirname, '..', '.venv', 'Scripts', 'python.exe');
    backend = spawn(executable, app.isPackaged ? [] : [path.join(__dirname, '..', 'app.py')], {
      windowsHide: true,
      env: {
        ...process.env,
        PYTHONUNBUFFERED: '1',
        SCRIPTTUBE_DESKTOP: '1',
        SCRIPTTUBE_TOKEN: token,
        SCRIPTTUBE_DOWNLOADS: app.getPath('downloads'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    let diagnostics = '';
    const timeout = setTimeout(() => reject(new Error('El motor de descarga no respondió a tiempo.')), 45000);
    backend.stderr.on('data', chunk => { diagnostics = (diagnostics + chunk.toString()).slice(-3000); });
    backend.stdout.on('data', chunk => {
      output = (output + chunk.toString()).slice(-4000);
      const match = output.match(/SCRIPTTUBE_READY:(\d+)/);
      if (match) {
        clearTimeout(timeout);
        backendUrl = `http://127.0.0.1:${match[1]}`;
        resolve();
      }
    });
    backend.on('error', error => { clearTimeout(timeout); reject(error); });
    backend.on('exit', code => {
      clearTimeout(timeout);
      if (!backendUrl) reject(new Error(`No se pudo iniciar Python (${code}). ${diagnostics}`));
      else if (!quitting) {
        dialog.showErrorBox('ScripTube', 'El motor de descarga se ha detenido. Vuelve a abrir la aplicación.');
        app.quit();
      }
    });
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.whenReady().then(async () => {
    try {
      await startBackend();
      ipcMain.handle('api', async (event, route, body) => {
        if (event.sender !== window.webContents || !routes.has(route)) throw new Error('Solicitud no permitida.');
        const response = await fetch(`${backendUrl}/api/${route}`, {
          method: body === undefined ? 'GET' : 'POST',
          headers: { 'Content-Type': 'application/json', 'X-ScriptTube-Token': token },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(route === 'analyze' ? 120000 : 15000),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
        return data;
      });
      ipcMain.handle('choose-folder', async event => {
        if (event.sender !== window.webContents) throw new Error('Solicitud no permitida.');
        const result = await dialog.showOpenDialog(window, { properties: ['openDirectory', 'createDirectory'] });
        return result.canceled ? null : result.filePaths[0];
      });
      window = new BrowserWindow({
        width: 1280, height: 900, minWidth: 920, minHeight: 720,
        title: 'ScripTube', backgroundColor: '#0f0f0f', show: false,
        icon: path.join(__dirname, 'icon.png'),
        autoHideMenuBar: true,
        webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
      });
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      window.webContents.on('will-navigate', event => event.preventDefault());
      window.once('ready-to-show', () => window.show());
      await window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
    } catch (error) {
      dialog.showErrorBox('No se pudo abrir ScripTube', error.message);
      app.quit();
    }
  });
}
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { quitting = true; stopBackend(); });
