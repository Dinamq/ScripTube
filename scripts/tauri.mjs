// Ejecuta Tauri compilando fuera de la carpeta del proyecto y, tras `build`, deja el instalador
// en release/ScripTube-Setup.exe.
//   node scripts/tauri.mjs dev     abre la aplicación en modo desarrollo
//   node scripts/tauri.mjs build   genera el instalador
//   node scripts/tauri.mjs test    pruebas del motor en Rust
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

// Rust genera miles de archivos: dentro de OneDrive se sincronizarían y bloquearían la compilación.
const targetDir = process.env.CARGO_TARGET_DIR
  || path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'ScripTube-build', 'cargo-target');
const cargoBin = path.join(os.homedir(), '.cargo', 'bin');
const env = {
  ...process.env,
  CARGO_TARGET_DIR: targetDir,
  PATH: `${cargoBin}${path.delimiter}${process.env.PATH}`,
};

function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, { cwd: ROOT, env, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// tauri-build exige que yt-dlp esté presente incluso para compilar las pruebas.
if (!existsSync(path.join(ROOT, 'src-tauri', 'resources', 'yt-dlp', 'yt-dlp.exe'))) {
  run('node', [path.join('scripts', 'fetch-yt-dlp.mjs')]);
}

if (args[0] === 'test') {
  run('cargo', ['test', '--manifest-path', path.join('src-tauri', 'Cargo.toml'), ...args.slice(1)]);
  process.exit(0);
}

// Restos de un empaquetado anterior en esta carpeta de trabajo hacen fallar a NSIS (error 4395).
if (args[0] === 'build') rmSync(path.join(targetDir, 'release', 'nsis'), { recursive: true, force: true });

run('npx', ['tauri', ...args]);

if (args[0] === 'build') {
  const bundleDir = path.join(targetDir, 'release', 'bundle', 'nsis');
  const installer = readdirSync(bundleDir)
    .filter((name) => name.endsWith('-setup.exe'))
    .map((name) => path.join(bundleDir, name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  if (!installer) {
    console.error(`No se encontró el instalador en ${bundleDir}`);
    process.exit(1);
  }
  mkdirSync(path.join(ROOT, 'release'), { recursive: true });
  const output = path.join(ROOT, 'release', 'ScripTube-Setup.exe');
  copyFileSync(installer, output);
  console.log(`\nInstalador listo: ${path.relative(ROOT, output)} (${(statSync(output).size / 1048576).toFixed(1)} MB)`);
}
