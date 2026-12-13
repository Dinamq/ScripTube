import { invoke } from '@tauri-apps/api/core';

/** Dentro de la aplicación habla con Rust; en `npm run ui` lo sustituye el motor simulado. */
export const inDesktopApp = '__TAURI_INTERNALS__' in window;

// Tauri rechaza con un texto: se convierte en Error para que la interfaz lea siempre `.message`.
const call = (command, args) =>
  invoke(command, args).catch((error) => {
    throw new Error(typeof error === 'string' ? error : error?.message || 'No se pudo completar la operación.');
  });

export const api = (route, body) =>
  inDesktopApp ? call('request', { route, body: body ?? null }) : window.desktop.request(route, body);

export const chooseFolder = () => (inDesktopApp ? call('choose_folder') : window.desktop.chooseFolder());

export const readClipboard = () =>
  inDesktopApp ? call('read_clipboard') : navigator.clipboard.readText();
