import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { explainProblem } from './format.js';

const HISTORY_KEY = 'scripttube-history';
const HISTORY_LIMIT = 30;
const RUNNING = ['starting', 'downloading', 'processing'];
const POLL_MS = 500;
const POLL_RETRY_MS = 1500;

export const isRunning = (item) => RUNNING.includes(item.status);
export const isFinished = (item) => ['done', 'error', 'cancelled'].includes(item.status);

function loadHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(saved) ? saved.slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

function saveHistory(entries) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Sin almacenamiento el historial vive solo en memoria.
  }
}

/**
 * Cola de la sesión: el motor descarga de una en una, así que los enlaces
 * añadidos esperan su turno y se lanzan solos al terminar el anterior.
 */
export function useDownloads() {
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState(loadHistory);
  const runningId = useRef(null);
  const pollTimer = useRef(null);
  const nextId = useRef(1);

  const patch = useCallback((id, changes) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }, []);

  const remember = useCallback((item, file) => {
    const entry = {
      title: item.title,
      channel: item.channel,
      platform: item.platform,
      thumbnail: item.thumbnail,
      duration: item.duration,
      format: item.format,
      file,
      date: new Date().toISOString(),
    };
    setHistory((previous) => {
      const updated = [entry, ...previous.filter((old) => old.file !== file)].slice(0, HISTORY_LIMIT);
      saveHistory(updated);
      return updated;
    });
  }, []);

  const watch = useCallback(
    (item) => {
      const tick = async () => {
        let state;
        try {
          state = await api('progress');
        } catch {
          pollTimer.current = setTimeout(tick, POLL_RETRY_MS);
          return;
        }
        if (RUNNING.includes(state.status)) {
          patch(item.id, { status: state.status, percent: state.percent || 0, speed: state.speed, eta: state.eta });
          pollTimer.current = setTimeout(tick, POLL_MS);
          return;
        }
        runningId.current = null;
        if (state.status === 'done') {
          patch(item.id, { status: 'done', percent: 100, file: state.file, cancelling: false });
          remember(item, state.file);
        } else if (state.status === 'cancelled') {
          patch(item.id, { status: 'cancelled', percent: 0, cancelling: false });
        } else {
          patch(item.id, {
            status: 'error',
            percent: 0,
            cancelling: false,
            error: explainProblem(state.detail),
          });
        }
      };
      tick();
    },
    [patch, remember],
  );

  const start = useCallback(
    async (item) => {
      runningId.current = item.id;
      patch(item.id, { status: 'starting', percent: 0, error: null });
      try {
        const result = await api('download', {
          url: item.url,
          filename: item.filename,
          format: item.format,
          quality: item.quality,
          directory: item.directory,
          overwrite: Boolean(item.overwrite),
        });
        if (result.exists) {
          runningId.current = null;
          patch(item.id, { status: 'exists', existing: result.exists });
          return;
        }
        watch(item);
      } catch (error) {
        runningId.current = null;
        patch(item.id, { status: 'error', error: error.message });
      }
    },
    [patch, watch],
  );

  useEffect(() => {
    if (runningId.current !== null) return;
    const next = items.find((item) => item.status === 'queued');
    if (next) start(next);
  }, [items, start]);

  useEffect(() => () => clearTimeout(pollTimer.current), []);

  const add = useCallback((download) => {
    const id = nextId.current++;
    setItems((current) => [...current, { ...download, id, status: 'queued', percent: 0 }]);
    return id;
  }, []);

  const cancel = useCallback(
    (id) => {
      if (runningId.current === id) {
        patch(id, { cancelling: true });
        api('cancel', {}).catch((error) => patch(id, { cancelling: false, error: error.message }));
      } else {
        setItems((current) => current.filter((item) => item.id !== id));
      }
    },
    [patch],
  );

  const remove = useCallback((id) => {
    if (runningId.current === id) return;
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const retry = useCallback((id) => patch(id, { status: 'queued', percent: 0, error: null }), [patch]);

  const replaceExisting = useCallback(
    (id) => patch(id, { status: 'queued', overwrite: true, existing: null }),
    [patch],
  );

  const clearFinished = useCallback(() => {
    setItems((current) => current.filter((item) => !isFinished(item)));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
  }, []);

  return { items, history, add, cancel, remove, retry, replaceExisting, clearFinished, clearHistory };
}
