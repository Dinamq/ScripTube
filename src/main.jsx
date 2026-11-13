import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import App from './App.jsx';

async function boot() {
  // Fuera de Electron no hay motor: en desarrollo se sustituye por uno simulado.
  if (import.meta.env.DEV && !window.desktop) await import('./dev/mock-bridge.js');
  createRoot(document.getElementById('root')).render(<App />);
}

boot();
