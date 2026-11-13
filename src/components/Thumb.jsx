import { useEffect, useState } from 'react';
import { Film, Music } from 'lucide-react';

/** Miniatura remota; si no carga queda el icono del formato. */
export function Thumb({ src, format, className = '', iconSize = 22, children }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const Icon = format === 'audio' ? Music : Film;

  return (
    <div className={`thumb ${className}`}>
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <Icon size={iconSize} aria-hidden="true" />
      )}
      {children}
    </div>
  );
}
