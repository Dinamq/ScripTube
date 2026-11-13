import { ArrowDownToLine, ChevronDown, ClipboardPaste, LoaderCircle, TriangleAlert } from 'lucide-react';
import { Thumb } from './Thumb.jsx';
import { plural } from '../format.js';

const QUALITIES = [
  ['Mejor', 'La mejor'],
  ['1080p', '1080p'],
  ['720p', '720p'],
  ['480p', '480p'],
];

function Blank() {
  return (
    <div className="ficha-body">
      <h2 className="blank-title">Pega un enlace para empezar</h2>
      <p className="blank-lead">
        Funciona con videos de YouTube y Shorts, TikTok, e Instagram y Reels. Un video por enlace, y tiene que ser
        público.
      </p>
      <ol className="blank-steps">
        <li>
          <span>
            <b>Copia el enlace</b> del video en tu navegador o con el botón Compartir.
          </span>
        </li>
        <li>
          <span>
            <b>Pégalo arriba</b> y elige si quieres el video o solo el audio.
          </span>
        </li>
        <li>
          <span>
            <b>Descarga</b> y pega el siguiente sin esperar: se ponen en cola.
          </span>
        </li>
      </ol>
      <div className="blank-lines" aria-hidden="true" />
    </div>
  );
}

function Waiting() {
  return (
    <div className="ficha-body">
      <div className="ficha-wait" role="status">
        <LoaderCircle size={30} className="spin" aria-hidden="true" />
        <strong>Leyendo el enlace</strong>
        <span>Buscamos el título, la duración y la miniatura.</span>
      </div>
    </div>
  );
}

function Problem({ message }) {
  return (
    <div className="ficha-body">
      <h2 className="blank-title">No hemos podido leer ese enlace</h2>
      <div className="ficha-error" role="alert">
        <TriangleAlert size={20} aria-hidden="true" />
        <p>{message}</p>
      </div>
    </div>
  );
}

export function Ficha({
  analysis,
  filename,
  format,
  quality,
  ffmpeg,
  waiting,
  onFilename,
  onFormat,
  onQuality,
  onDownload,
  onClipboard,
  onRetry,
}) {
  const isAudio = format === 'audio';
  const { status, info } = analysis;

  let body;
  let action = null;
  if (status === 'loading') body = <Waiting />;
  else if (status === 'error') {
    body = <Problem message={analysis.error} />;
    action = (
      <button type="button" className="go is-quiet cond" onClick={onRetry}>
        Probar con otro enlace
      </button>
    );
  } else if (status !== 'ready') {
    body = <Blank />;
    action = (
      <button type="button" className="go is-quiet cond" onClick={onClipboard}>
        <ClipboardPaste size={20} aria-hidden="true" />
        Pegar del portapapeles
      </button>
    );
  } else {
    action = (
      <>
        <button className="go cond" form="ficha-form" disabled={!filename.trim()}>
          <ArrowDownToLine size={22} aria-hidden="true" />
          Descargar {isAudio ? 'audio' : 'video'}
        </button>
        {waiting > 0 && (
          <p className="ficha-after">Se pondrá en cola detrás de {plural(waiting, 'descarga', 'descargas')}.</p>
        )}
      </>
    );
    body = (
      <form
        id="ficha-form"
        className="ficha-body"
        onSubmit={(event) => {
          event.preventDefault();
          onDownload();
        }}
      >
        <Thumb src={info.thumbnail} format={format} className="ficha-thumb" iconSize={40}>
          <span className="thumb-tag is-platform">{info.platform}</span>
          {info.duration !== '0:00' && <span className="thumb-tag is-duration">{info.duration}</span>}
        </Thumb>

        <div>
          <h2 className="ficha-title" title={info.title}>
            {info.title}
          </h2>
          {info.channel && <p className="ficha-meta">{info.channel}</p>}
        </div>

        <fieldset className="field">
          <legend>¿Qué quieres guardar?</legend>
          <div className="seg">
            <label>
              <input type="radio" name="format" checked={!isAudio} onChange={() => onFormat('video')} />
              <span className="seg-face">
                <span>
                  <b className="cond">Video</b>
                  <small>MP4, con imagen y sonido</small>
                </span>
              </span>
            </label>
            <label>
              <input
                type="radio"
                name="format"
                checked={isAudio}
                disabled={!ffmpeg}
                onChange={() => onFormat('audio')}
              />
              <span className="seg-face">
                <span>
                  <b className="cond">Audio</b>
                  <small>{ffmpeg ? 'MP3, solo el sonido' : 'Necesita FFmpeg'}</small>
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        <div className="ficha-pair">
          <div className="field">
            <label htmlFor="quality">Calidad del video</label>
            <div className="select">
              <select
                id="quality"
                className="control"
                value={quality}
                disabled={isAudio}
                onChange={(event) => onQuality(event.target.value)}
              >
                {QUALITIES.map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} aria-hidden="true" />
            </div>
          </div>
          <div className="field">
            <label htmlFor="filename">Nombre del archivo</label>
            <input
              id="filename"
              className="control"
              value={filename}
              spellCheck={false}
              onChange={(event) => onFilename(event.target.value)}
            />
          </div>
        </div>

        {!ffmpeg && (
          <p className="ficha-hint">
            Sin FFmpeg instalado no se puede extraer el audio y algunos videos bajan con menos calidad.
          </p>
        )}
      </form>
    );
  }

  return (
    <section className={`ficha label ${isAudio ? 'is-audio' : ''}`} aria-label="Video analizado" aria-busy={status === 'loading'}>
      <div className="stripes" aria-hidden="true" />
      {body}
      {action && <div className="ficha-actions">{action}</div>}
    </section>
  );
}
