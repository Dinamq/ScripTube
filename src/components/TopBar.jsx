import { ClipboardPaste, FolderInput, FolderOpen, LoaderCircle, Search, X } from 'lucide-react';
import { folderName } from '../format.js';
import logo from '../assets/logo.svg';

export function TopBar({
  url,
  inputRef,
  analyzing,
  engineReady,
  directory,
  onUrlChange,
  onAnalyze,
  onPasteLink,
  onClipboard,
  onChooseFolder,
  onOpenFolder,
}) {
  const submit = (event) => {
    event.preventDefault();
    onAnalyze(url);
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <h1 className="brand cond">
          <img className="brand-mark" src={logo} alt="" />
          ScripTube
        </h1>

        <form className="linkbar label" onSubmit={submit}>
          <label className="visually-hidden" htmlFor="link">
            Enlace del video
          </label>
          <input
            id="link"
            ref={inputRef}
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            autoFocus
            placeholder="Pega aquí el enlace de YouTube, TikTok o Instagram"
            value={url}
            onChange={(event) => onUrlChange(event.target.value)}
            onPaste={onPasteLink}
          />
          {url ? (
            <button type="button" className="linkbar-aux" onClick={() => onUrlChange('')} aria-label="Borrar el enlace">
              <X size={16} aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="linkbar-aux" onClick={onClipboard}>
              <ClipboardPaste size={16} aria-hidden="true" />
              Pegar
            </button>
          )}
          <button className="linkbar-go cond" disabled={!url.trim() || analyzing || !engineReady}>
            {analyzing ? (
              <LoaderCircle size={17} className="spin" aria-hidden="true" />
            ) : (
              <Search size={17} aria-hidden="true" />
            )}
            {analyzing ? 'Analizando' : 'Analizar'}
          </button>
        </form>

        <button
          type="button"
          className="chip"
          onClick={onChooseFolder}
          disabled={!engineReady}
          title={directory ? `Cambiar la carpeta de destino: ${directory}` : undefined}
        >
          <FolderInput size={17} aria-hidden="true" />
          <span className="chip-label">Guardar en</span>
          <span className="chip-value">{directory ? folderName(directory) : 'Buscando carpeta…'}</span>
        </button>
        <button
          type="button"
          className="chip chip-icon"
          onClick={onOpenFolder}
          disabled={!directory}
          aria-label="Abrir la carpeta de destino"
          title="Abrir la carpeta de destino"
        >
          <FolderOpen size={17} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
