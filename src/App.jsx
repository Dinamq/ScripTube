import { useCallback, useEffect, useRef, useState } from 'react';
import { TriangleAlert, X } from 'lucide-react';
import { api, chooseFolder } from './api.js';
import { parentFolder } from './format.js';
import { isRunning, useDownloads } from './useDownloads.js';
import { TopBar } from './components/TopBar.jsx';
import { Ficha } from './components/Ficha.jsx';
import { Shelf } from './components/Shelf.jsx';

const PREFS_KEY = 'scripttube-prefs';
const DEFAULT_PREFS = { format: 'video', quality: 'Mejor', directory: '' };
const looksLikeLink = (text) => /^https?:\/\/\S+$/i.test(text);
const isTyping = (target) => target instanceof HTMLElement && target.closest('input, textarea, select');

function loadPrefs() {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    return DEFAULT_PREFS;
  }
}

export default function App() {
  const [config, setConfig] = useState(null);
  const [notice, setNotice] = useState('');
  const [engineDown, setEngineDown] = useState(false);
  const [url, setUrl] = useState('');
  const [analysis, setAnalysis] = useState({ status: 'idle' });
  const [filename, setFilename] = useState('');
  const [prefs, setPrefs] = useState(loadPrefs);
  const downloads = useDownloads();
  const linkInput = useRef(null);
  const analysisRun = useRef(0);

  const directory = prefs.directory || config?.download_dir || '';
  const format = prefs.format === 'audio' && config?.ffmpeg ? 'audio' : 'video';
  const report = useCallback((error) => setNotice(error.message), []);

  useEffect(() => {
    api('config')
      .then(setConfig)
      .catch((error) => {
        setEngineDown(true);
        setNotice(`No se pudo conectar con el motor de descarga. Cierra y vuelve a abrir ScriptTube. (${error.message})`);
      });
  }, []);

  const updatePrefs = useCallback((changes) => {
    setPrefs((current) => {
      const updated = { ...current, ...changes };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(updated));
      } catch {
        // Sin almacenamiento las preferencias duran solo esta sesión.
      }
      return updated;
    });
  }, []);

  const analyze = useCallback(async (value) => {
    const link = value.trim();
    if (!link) {
      linkInput.current?.focus();
      return;
    }
    const run = ++analysisRun.current;
    setAnalysis({ status: 'loading' });
    try {
      const info = await api('analyze', { url: link });
      if (run !== analysisRun.current) return;
      setAnalysis({ status: 'ready', url: link, info });
      setFilename(info.filename);
    } catch (error) {
      if (run !== analysisRun.current) return;
      setAnalysis({ status: 'error', error: error.message });
    }
  }, []);

  const changeUrl = useCallback((value) => {
    analysisRun.current += 1;
    setUrl(value);
    setAnalysis({ status: 'idle' });
  }, []);

  const takeLink = useCallback(
    (text) => {
      setUrl(text);
      analyze(text);
    },
    [analyze],
  );

  const resetComposer = useCallback(() => {
    changeUrl('');
    setFilename('');
    linkInput.current?.focus();
  }, [changeUrl]);

  const fromClipboard = useCallback(async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (looksLikeLink(text)) {
        takeLink(text);
        return;
      }
    } catch {
      // Sin permiso para leer el portapapeles: el usuario pega a mano.
    }
    linkInput.current?.focus();
  }, [takeLink]);

  const pasteIntoField = useCallback(
    (event) => {
      const text = event.clipboardData.getData('text').trim();
      if (!looksLikeLink(text)) return;
      event.preventDefault();
      takeLink(text);
    },
    [takeLink],
  );

  // Ctrl+V en cualquier parte de la ventana equivale a pegar en el campo de enlace.
  useEffect(() => {
    const onPaste = (event) => {
      if (isTyping(event.target)) return;
      const text = event.clipboardData?.getData('text').trim();
      if (text && looksLikeLink(text)) takeLink(text);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [takeLink]);

  const queueDownload = () => {
    const { info } = analysis;
    downloads.add({
      url: analysis.url,
      title: info.title,
      channel: info.channel,
      platform: info.platform,
      duration: info.duration,
      thumbnail: info.thumbnail,
      filename: filename.trim(),
      format,
      quality: prefs.quality,
      directory,
    });
    resetComposer();
  };

  const pickFolder = async () => {
    try {
      const selected = await chooseFolder();
      if (selected) updatePrefs({ directory: selected });
    } catch (error) {
      report(error);
    }
  };

  const openFolder = (path) => api('open', { kind: 'folder', directory: path }).catch(report);

  const actions = {
    cancel: downloads.cancel,
    remove: downloads.remove,
    retry: downloads.retry,
    replaceExisting: downloads.replaceExisting,
    clearFinished: downloads.clearFinished,
    clearHistory: downloads.clearHistory,
    openFile: (file) => api('open', { kind: 'file', file }).catch(report),
    openFolderOf: (file) => openFolder(parentFolder(file)),
  };

  const waiting = downloads.items.filter((item) => isRunning(item) || item.status === 'queued').length;

  return (
    <div className="app">
      <TopBar
        url={url}
        inputRef={linkInput}
        analyzing={analysis.status === 'loading'}
        engineReady={Boolean(config)}
        directory={directory}
        onUrlChange={changeUrl}
        onAnalyze={analyze}
        onPasteLink={pasteIntoField}
        onClipboard={fromClipboard}
        onChooseFolder={pickFolder}
        onOpenFolder={() => openFolder(directory)}
      />

      <div>
        {notice && (
          <div className="notice label" role="alert">
            <TriangleAlert size={18} aria-hidden="true" />
            <p>{notice}</p>
            <button type="button" className="row-btn is-icon" onClick={() => setNotice('')} aria-label="Cerrar el aviso">
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <main className="workspace">
        <Ficha
          analysis={analysis}
          filename={filename}
          format={format}
          quality={prefs.quality}
          ffmpeg={config ? config.ffmpeg : true}
          waiting={waiting}
          onFilename={setFilename}
          onFormat={(value) => updatePrefs({ format: value })}
          onQuality={(value) => updatePrefs({ quality: value })}
          onDownload={queueDownload}
          onClipboard={fromClipboard}
          onRetry={resetComposer}
        />
        <Shelf
          items={downloads.items}
          history={downloads.history}
          engine={config ? 'ready' : engineDown ? 'down' : 'starting'}
          actions={actions}
        />
      </main>
    </div>
  );
}
