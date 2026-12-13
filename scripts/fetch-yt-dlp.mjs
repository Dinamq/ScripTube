// Descarga la versión oficial de yt-dlp para Windows en carpeta (yt-dlp_win.zip), comprueba su
// SHA-256 con la lista que publica el propio proyecto y la deja en src-tauri/resources/yt-dlp/,
// desde donde Tauri la incluye en el instalador.
// Se usa la versión en carpeta porque arranca en medio segundo; la de un solo archivo tarda cinco.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = path.join(ROOT, 'src-tauri', 'resources', 'yt-dlp');
const RELEASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
const ASSET = 'yt-dlp_win.zip';

async function download(url) {
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) throw new Error(`${url} respondió ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function main() {
  if (!process.argv.includes('--force') && existsSync(path.join(TARGET, 'yt-dlp.exe'))) {
    console.log(`yt-dlp ya está en ${path.relative(ROOT, TARGET)} (usa --force para actualizarlo)`);
    return;
  }
  const sums = (await download(`${RELEASE}/SHA2-256SUMS`)).toString('utf8');
  const expected = sums
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .find(([, name]) => name === ASSET)?.[0]
    ?.toLowerCase();
  if (!expected) throw new Error(`La lista SHA2-256SUMS no incluye ${ASSET}`);

  const archive = await download(`${RELEASE}/${ASSET}`);
  const actual = createHash('sha256').update(archive).digest('hex');
  if (actual !== expected) throw new Error(`SHA-256 de ${ASSET} no coincide: esperado ${expected}, recibido ${actual}`);

  const zipPath = path.join(os.tmpdir(), `scriptube-${process.pid}-${ASSET}`);
  await writeFile(zipPath, archive);
  await rm(TARGET, { recursive: true, force: true });
  await mkdir(TARGET, { recursive: true });
  // El tar.exe de Windows 10 y 11 descomprime zip; el de Git Bash es otro y tomaría «C:» por un servidor.
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  execFileSync(tar, ['-xf', zipPath, '-C', TARGET]);
  await rm(zipPath, { force: true });
  if (!existsSync(path.join(TARGET, 'yt-dlp.exe'))) throw new Error(`${ASSET} no contiene yt-dlp.exe`);
  const version = execFileSync(path.join(TARGET, 'yt-dlp.exe'), ['--version']).toString().trim();
  console.log(`yt-dlp ${version} descargado y verificado (SHA-256 ${actual})`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
