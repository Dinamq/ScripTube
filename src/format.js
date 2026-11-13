const decimal = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dayAndMonth = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
const hourAndMinute = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });

export const formatSpeed = (bytesPerSecond) => `${decimal.format(bytesPerSecond / 1048576)} MB/s`;

export function formatRemaining(seconds) {
  const rounded = Math.max(0, Math.round(seconds));
  return rounded < 60 ? `quedan ${rounded} s` : `quedan ${Math.ceil(rounded / 60)} min`;
}

export function formatWhen(isoDate) {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay ? `hoy, ${hourAndMinute.format(date)}` : dayAndMonth.format(date);
}

const lastSeparator = (path) => Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));

export const folderName = (path) => path.slice(lastSeparator(path) + 1) || path;

export const parentFolder = (path) => path.slice(0, lastSeparator(path));

export const fileExtension = (format) => (format === 'audio' ? 'MP3' : 'MP4');

const KNOWN_PROBLEMS = [
  [/private video|is private|privado/i, 'El video es privado.'],
  [/sign in|log in|login required|inicia sesión|cookies/i, 'La plataforma pide iniciar sesión para ver este video.'],
  [/unavailable|not available|removed|does not exist|no longer/i, 'El video ya no está disponible.'],
  [/429|too many requests|rate.?limit/i, 'La plataforma está limitando las descargas. Espera unos minutos y reinténtalo.'],
  [/getaddrinfo|timed out|connection|network|unreachable|temporary failure/i,
    'No hay conexión con la plataforma. Revisa tu internet y reinténtalo.'],
  [/ffmpeg|ffprobe/i, 'Falta FFmpeg para terminar de procesar este archivo.'],
  [/no space|disk full|espacio/i, 'No queda espacio en el disco de destino.'],
  [/permission|acceso denegado|access is denied/i, 'Windows no permite escribir en esa carpeta. Elige otra carpeta de destino.'],
];

/** Traduce un error del motor a una frase que diga qué pasó y qué hacer. */
export function explainProblem(detail) {
  const text = String(detail || '')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/^ERROR:\s*/i, '')
    .replace(/^\[[^\]]+\]\s*(?:[\w-]+:\s)?/, '')
    .trim();
  const known = KNOWN_PROBLEMS.find(([pattern]) => pattern.test(text));
  if (known) return known[1];
  return text || 'La descarga no se pudo completar.';
}

export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
