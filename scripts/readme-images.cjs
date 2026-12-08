// Regenera las imágenes del README en docs/img: npm run docs:images
// Usa el motor simulado de src/dev/mock-bridge.js, con contenido de ejemplo inventado.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'img');
const PORT = 5199;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const HELPERS = `
  window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  window.until = async (test) => { for (let i = 0; i < 300 && !test(); i++) await sleep(100); };
  window.analyze = async (link) => {
    const el = document.getElementById('link');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, link);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(60);
    document.querySelector('.linkbar').requestSubmit();
    await until(() => document.querySelector('form.ficha-body, .ficha-error'));
    await sleep(100);
  };
  window.queue = async (link, audio) => {
    await analyze(link);
    document.querySelectorAll('.seg input')[audio ? 1 : 0].click();
    await sleep(60);
    document.querySelector('form.ficha-body').requestSubmit();
    await sleep(150);
  };
  window.session = async () => {
    await queue('https://youtu.be/bici', true);
    await queue('https://youtu.be/charla-falla', false);
    await queue('https://youtu.be/pan-existe', false);
    await until(() => document.querySelector('.tape-word.is-done'));
    await queue('https://www.tiktok.com/@cocinaconluis/video/1?pausa', false);
    await queue('https://www.instagram.com/reel/caleta/', true);
    await queue('https://youtu.be/largo', true);
    await until(() => (document.querySelector('.tape-percent')?.textContent || '').startsWith('64'));
    await analyze('https://youtu.be/q2Gk8fN3aTs');
  };
  true;
`;

const SCENES = [
  { file: 'app.png', query: '?speed=4', run: 'session()' },
  { file: 'history.png', query: '?historial', run: "document.getElementById('tab-history').click()" },
];

async function capture(window, file) {
  const image = await window.webContents.capturePage();
  await fs.writeFile(path.join(OUT, file), image.toPNG());
  console.log(file, image.getSize());
}

// Entre una ventana y la siguiente no queda ninguna abierta; sin esto Electron se cerraría.
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: PORT, strictPort: true } });
  await server.listen();
  try {
    await fs.mkdir(OUT, { recursive: true });

    const banner = new BrowserWindow({ width: 1280, height: 400, useContentSize: true, show: false });
    await banner.loadFile(path.join(ROOT, 'docs', 'banner.html'));
    await banner.webContents.executeJavaScript('document.fonts.ready');
    await sleep(300);
    await capture(banner, 'banner.png');
    banner.destroy();

    // Oculta, la ventana no repinta todas las zonas que cambian y la captura sale a medias.
    const window = new BrowserWindow({
      width: 1280, height: 900, useContentSize: true, show: true, autoHideMenuBar: true,
      webPreferences: { backgroundThrottling: false },
    });
    for (const scene of SCENES) {
      await window.webContents.session.clearStorageData({ storages: ['localstorage'] });
      await window.loadURL(`http://localhost:${PORT}/${scene.query}`);
      await sleep(700);
      await window.webContents.executeJavaScript(HELPERS);
      await window.webContents.executeJavaScript("until(() => document.querySelector('.engine.is-ready'))");
      await window.webContents.executeJavaScript(scene.run);
      await window.webContents.executeJavaScript(
        'Promise.all([...document.images].map((img) => img.decode().catch(() => {})))',
      );
      await sleep(1600);
      await capture(window, scene.file);
    }
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await server.close();
    app.exit(process.exitCode ?? 0);
  }
});
