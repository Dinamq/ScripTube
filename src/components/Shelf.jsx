import { useState } from 'react';
import {
  Ban,
  Check,
  CircleAlert,
  Clock3,
  Files,
  FolderOpen,
  LoaderCircle,
  Play,
  RotateCcw,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { Thumb } from './Thumb.jsx';
import { isFinished, isRunning } from '../useDownloads.js';
import { fileExtension, formatRemaining, formatSpeed, formatWhen, plural } from '../format.js';

function Code({ format, duration }) {
  const length = duration && duration !== '0:00' ? `${duration} · ` : '';
  return (
    <div className="tape-code">
      <b className="cond">{format === 'audio' ? 'Audio' : 'Video'}</b>
      <span>
        {length}
        {fileExtension(format)}
      </span>
    </div>
  );
}

function RowButton({ icon: Icon, children, label, strong, onClick }) {
  const className = `row-btn ${children ? '' : 'is-icon'} ${strong ? 'is-strong' : ''}`;
  return (
    <button type="button" className={className} onClick={onClick} aria-label={label} title={label}>
      <Icon size={14} aria-hidden="true" />
      {children}
    </button>
  );
}

/** Estado de la fila: palabra, marca propia y acciones. */
function Status({ item, ahead, actions }) {
  const { status } = item;
  const remove = <RowButton icon={X} label="Quitar de la lista" onClick={() => actions.remove(item.id)} />;

  if (status === 'queued') {
    return (
      <>
        <span className="tape-word cond is-waiting">
          <Clock3 size={17} aria-hidden="true" />
          En cola
        </span>
        <div className="tape-actions">
          <span className="tape-detail">{ahead > 0 ? `Detrás de ${ahead}` : 'Es la siguiente'}</span>
          {remove}
        </div>
      </>
    );
  }

  if (isRunning(item)) {
    const downloading = status === 'downloading';
    const detail = item.cancelling
      ? 'Cancelando…'
      : downloading
        ? [item.speed && formatSpeed(item.speed), item.eta != null && formatRemaining(item.eta)]
            .filter(Boolean)
            .join(' · ')
        : status === 'processing'
          ? 'Dando el último paso'
          : 'Conectando';
    return (
      <>
        {downloading ? (
          <span className="tape-percent" aria-hidden="true">
            {Math.round(item.percent)} %
          </span>
        ) : (
          <span className="tape-word cond">
            <LoaderCircle size={17} className="spin" aria-hidden="true" />
            {status === 'processing' ? 'Procesando' : 'Preparando'}
          </span>
        )}
        <div className="tape-actions">
          <span className="tape-detail">{detail}</span>
          {!item.cancelling && (
            <RowButton icon={Ban} label="Cancelar esta descarga" onClick={() => actions.cancel(item.id)} />
          )}
        </div>
      </>
    );
  }

  if (status === 'done') {
    return (
      <>
        <span className="tape-word cond is-done">
          <Check size={19} strokeWidth={3} aria-hidden="true" />
          Lista
        </span>
        <div className="tape-actions">
          <RowButton icon={Play} onClick={() => actions.openFile(item.file)}>
            Abrir
          </RowButton>
          <RowButton icon={FolderOpen} label="Ver en su carpeta" onClick={() => actions.openFolderOf(item.file)} />
          {remove}
        </div>
      </>
    );
  }

  if (status === 'exists') {
    return (
      <>
        <span className="tape-word cond">
          <Files size={17} aria-hidden="true" />
          Ya existe
        </span>
        <div className="tape-actions">
          <RowButton icon={RotateCcw} strong onClick={() => actions.replaceExisting(item.id)}>
            Reemplazar
          </RowButton>
          <RowButton icon={X} onClick={() => actions.remove(item.id)}>
            Omitir
          </RowButton>
        </div>
      </>
    );
  }

  const failed = status === 'error';
  return (
    <>
      <span className={`tape-word cond ${failed ? 'is-failed' : 'is-waiting'}`}>
        {failed ? <TriangleAlert size={17} aria-hidden="true" /> : <Ban size={17} aria-hidden="true" />}
        {failed ? 'Falló' : 'Cancelada'}
      </span>
      <div className="tape-actions">
        <RowButton icon={RotateCcw} onClick={() => actions.retry(item.id)}>
          Reintentar
        </RowButton>
        {remove}
      </div>
    </>
  );
}

function metaLine(item) {
  if (item.status === 'error') return item.error;
  if (item.status === 'exists') return `«${item.existing}» ya está en la carpeta de destino.`;
  const quality = item.format === 'audio' ? null : item.quality === 'Mejor' ? 'La mejor calidad' : item.quality;
  return [item.platform, item.channel, quality].filter(Boolean).join(' · ');
}

function Tape({ item, ahead, actions }) {
  const working = item.status === 'starting' || item.status === 'processing';
  const percent = item.status === 'done' ? 100 : item.percent || 0;

  return (
    <li className={`tape label ${item.format === 'audio' ? 'is-audio' : ''}`} style={{ '--p': percent }}>
      <Code format={item.format} duration={item.duration} />
      <Thumb src={item.thumbnail} format={item.format} className="tape-thumb" />
      <div className="tape-text">
        <h3 className="tape-title" title={item.title}>
          {item.title}
        </h3>
        <p className={`tape-meta ${item.status === 'error' ? 'is-problem' : ''}`}>{metaLine(item)}</p>
      </div>
      <div className="tape-status">
        <Status item={item} ahead={ahead} actions={actions} />
      </div>
      <div
        className={`tape-band ${working ? 'is-working' : ''}`}
        role="progressbar"
        aria-label={`Progreso de ${item.title}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={working ? undefined : Math.round(percent)}
      >
        <i />
      </div>
    </li>
  );
}

function SavedTape({ entry, actions }) {
  return (
    <li className={`tape label ${entry.format === 'audio' ? 'is-audio' : ''}`} style={{ '--p': 100 }}>
      <Code format={entry.format} duration={entry.duration} />
      <Thumb src={entry.thumbnail} format={entry.format} className="tape-thumb" />
      <div className="tape-text">
        <h3 className="tape-title" title={entry.title}>
          {entry.title}
        </h3>
        <p className="tape-meta" title={entry.file}>
          {[entry.platform, formatWhen(entry.date)].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="tape-status">
        <div className="tape-actions">
          <RowButton icon={Play} onClick={() => actions.openFile(entry.file)}>
            Abrir
          </RowButton>
          <RowButton icon={FolderOpen} label="Ver en su carpeta" onClick={() => actions.openFolderOf(entry.file)} />
        </div>
      </div>
      <div className="tape-band" aria-hidden="true">
        <i />
      </div>
    </li>
  );
}

function summarize(items) {
  const count = (test) => items.filter(test).length;
  const done = count((item) => item.status === 'done');
  const running = count(isRunning);
  const queued = count((item) => item.status === 'queued');
  const trouble = count((item) => ['error', 'exists'].includes(item.status));
  return [
    plural(items.length, 'descarga', 'descargas'),
    done && plural(done, 'lista', 'listas'),
    running && `${running} en curso`,
    queued && `${queued} en cola`,
    trouble && `${trouble} por revisar`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function Shelf({ items, history, engine, actions }) {
  const [view, setView] = useState('session');
  const [confirmingClear, setConfirmingClear] = useState(false);
  const showingHistory = view === 'history';
  const queued = items.filter((item) => item.status === 'queued');

  const select = (next) => {
    setView(next);
    setConfirmingClear(false);
  };

  let headAction = null;
  if (showingHistory && history.length > 0) {
    headAction = confirmingClear ? (
      <>
        <button type="button" className="ghost is-danger" onClick={() => { actions.clearHistory(); setConfirmingClear(false); }}>
          Sí, vaciar la lista
        </button>
        <button type="button" className="ghost" onClick={() => setConfirmingClear(false)}>
          No
        </button>
      </>
    ) : (
      <button type="button" className="ghost" onClick={() => setConfirmingClear(true)}>
        <Trash2 size={15} aria-hidden="true" />
        Vaciar historial
      </button>
    );
  } else if (!showingHistory && items.some(isFinished)) {
    headAction = (
      <button type="button" className="ghost" onClick={actions.clearFinished}>
        <Check size={15} aria-hidden="true" />
        Quitar terminadas
      </button>
    );
  }

  return (
    <section className="shelf">
      <div className="shelf-head">
        <div className="tabs" role="tablist" aria-label="Descargas">
          <button
            type="button"
            role="tab"
            id="tab-session"
            className="tab cond"
            aria-selected={!showingHistory}
            aria-controls="shelf-panel"
            onClick={() => select('session')}
          >
            Descargas de hoy
          </button>
          <button
            type="button"
            role="tab"
            id="tab-history"
            className="tab cond"
            aria-selected={showingHistory}
            aria-controls="shelf-panel"
            onClick={() => select('history')}
          >
            Historial
            {history.length > 0 && <span className="tab-count">{history.length}</span>}
          </button>
        </div>
        <div className="shelf-head-actions">{headAction}</div>
      </div>

      <div
        id="shelf-panel"
        role="tabpanel"
        aria-labelledby={showingHistory ? 'tab-history' : 'tab-session'}
        className="shelf-panel"
      >
        <ul className="shelf-list">
        {showingHistory
          ? history.map((entry) => <SavedTape key={entry.file + entry.date} entry={entry} actions={actions} />)
          : items.map((item) => (
              <Tape
                key={item.id}
                item={item}
                ahead={queued.indexOf(item)}
                actions={actions}
              />
            ))}

        {!showingHistory && items.length === 0 && (
          <li className="slot">
            <h3>Aquí verás lo que descargues hoy</h3>
            <p>
              Cada enlace aparece con su progreso. No hace falta esperar a que termine uno para añadir el siguiente:
              se descargan por turno.
            </p>
            {history.length > 0 && (
              <button type="button" className="ghost" onClick={() => select('history')}>
                Ver {plural(history.length, 'descarga anterior', 'descargas anteriores')}
              </button>
            )}
          </li>
        )}
        {showingHistory && history.length === 0 && (
          <li className="slot">
            <h3>Todavía no hay nada en el historial</h3>
            <p>Las descargas que terminen se quedan aquí para que puedas abrirlas otro día.</p>
          </li>
        )}
        </ul>
      </div>

      <footer className="shelf-foot">
        <span className="shelf-summary" aria-live="polite">
          {showingHistory
            ? 'Vaciar el historial no borra los archivos.'
            : items.length > 0
              ? summarize(items)
              : 'Solo contenido público. Un video por enlace.'}
        </span>
        <span className={`engine is-${engine}`} role="status">
          {engine === 'ready' && <Check size={15} strokeWidth={3} aria-hidden="true" />}
          {engine === 'down' && <CircleAlert size={15} aria-hidden="true" />}
          {engine === 'ready' ? 'Motor conectado' : engine === 'down' ? 'Motor sin conexión' : 'Conectando con el motor…'}
        </span>
      </footer>
    </section>
  );
}
