// Genera los iconos de la aplicación a partir de src/assets/logo.svg: npm run icons
//   build/icon.png    512 px, del que electron-builder saca el icono del ejecutable y del instalador
//   electron/icon.png 256 px, icono de la ventana
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const TARGETS = [
  { file: path.join(ROOT, 'build', 'icon.png'), size: 512 },
  { file: path.join(ROOT, 'electron', 'icon.png'), size: 256 },
];

app.whenReady().then(async () => {
  try {
    const svg = await fs.readFile(path.join(ROOT, 'src', 'assets', 'logo.svg'), 'utf8');
    const window = new BrowserWindow({ show: false });
    await window.loadURL('about:blank');
    for (const { file, size } of TARGETS) {
      const dataUrl = await window.webContents.executeJavaScript(`(async () => {
        const image = new Image();
        image.src = ${JSON.stringify(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`)};
        await image.decode();
        const canvas = Object.assign(document.createElement('canvas'), { width: ${size}, height: ${size} });
        canvas.getContext('2d').drawImage(image, 0, 0, ${size}, ${size});
        return canvas.toDataURL('image/png');
      })()`);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
      console.log(path.relative(ROOT, file), `${size}x${size}`);
    }
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    app.exit(process.exitCode ?? 0);
  }
});
