const { app } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

function finish(exitCode) {
  clearTimeout(timeout);
  // app.quit() termina con código 0 aunque process.exitCode indique un fallo.
  app.once('quit', () => process.exit(exitCode));
  app.quit();
}

const timeout = setTimeout(() => {
  console.error('La prueba de escritorio agotó el tiempo de espera');
  finish(1);
}, 60000);

app.on('browser-window-created', (_event, window) => {
  window.webContents.once('did-finish-load', async () => {
    try {
      const config = await window.webContents.executeJavaScript("window.desktop.request('config')");
      if (!config.download_dir) throw new Error('Falta la carpeta de descargas');
      const posted = await window.webContents.executeJavaScript("window.desktop.request('cancel', {})");
      if (!posted.ok) throw new Error('El motor rechazó una petición POST');
      await new Promise(resolve => setTimeout(resolve, 1000));
      const rendered = await window.webContents.executeJavaScript("document.querySelector('.app h1') !== null");
      if (!rendered) throw new Error('React no se renderizó');
      const isolation = await window.webContents.executeJavaScript("typeof require === 'undefined' && typeof process === 'undefined'");
      if (!isolation) throw new Error('El aislamiento del renderer ha fallado');
      const screenshot = await window.webContents.capturePage();
      await fs.mkdir(path.join(__dirname, '..', 'artifacts'), { recursive: true });
      await fs.writeFile(path.join(__dirname, '..', 'artifacts', 'desktop.png'), screenshot.toPNG());
      console.log('PASS: arranque de Electron, comunicación con Python, renderizado de React y aislamiento');
      finish(0);
    } catch (error) {
      console.error(error);
      finish(1);
    }
  });
});

require('../electron/main.cjs');
