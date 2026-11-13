/**
 * Motor simulado para diseñar la interfaz en el navegador con `npm run ui`.
 * Solo se carga en desarrollo y cuando no existe el puente real de Electron.
 *
 * Palabras en el enlace que fuerzan un estado:
 *   privado -> el análisis falla · perfil -> rechazo de perfil
 *   falla -> la descarga falla a mitad · existe -> el archivo ya existe
 *   pausa -> la descarga se detiene al 64 % (para capturas)
 * Parámetros de la página: ?speed=3 acelera, ?historial rellena el historial,
 * ?sinffmpeg simula un equipo sin FFmpeg.
 */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const FIXTURES = [
  {
    match: 'tiktok',
    title: 'Receta de tortilla de patatas en 60 segundos',
    channel: '@cocinaconluis',
    duration: '1:02',
    platform: 'TikTok',
    thumbnail: 'https://i.ytimg.com/vi/9bZkp7q19f0/hqdefault.jpg',
  },
  {
    match: 'instagram',
    title: 'Atardecer en la playa de la Caleta',
    channel: '@sur.fotos',
    duration: '0:27',
    platform: 'Instagram',
    thumbnail: 'https://i.ytimg.com/vi/kJQP7kiw5Fk/hqdefault.jpg',
  },
  {
    match: 'largo',
    title:
      'Concierto acústico completo en directo desde la Sala Verde con todos los invitados especiales de la gira de otoño (versión extendida remasterizada)',
    channel: 'Sala Verde Conciertos y Grabaciones en Directo',
    duration: '1:42:10',
    platform: 'YouTube',
    thumbnail: 'https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg',
  },
  {
    match: 'zoo',
    title: 'Me at the zoo',
    channel: 'jawed',
    duration: '0:19',
    platform: 'YouTube',
    thumbnail: 'https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg',
  },
  {
    match: '',
    title: 'Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)',
    channel: 'Rick Astley',
    duration: '3:33',
    platform: 'YouTube',
    thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
  },
];

const params = new URLSearchParams(location.search);
const speed = Number(params.get('speed')) || 1;
let state = { status: 'idle' };
let cancelled = false;

function fail(message) {
  throw new Error(message);
}

async function run(job) {
  const extension = job.format === 'audio' ? 'mp3' : 'mp4';
  for (let percent = 0; percent <= 100; percent += 4) {
    if (cancelled) {
      state = { status: 'cancelled' };
      return;
    }
    if (job.url.includes('falla') && percent > 40) {
      state = { status: 'error', detail: 'ERROR: [youtube] Este video ya no está disponible.' };
      return;
    }
    state = { status: 'downloading', percent, speed: 4.2 * 1048576, eta: Math.round((100 - percent) / 8) };
    while (job.url.includes('pausa') && percent >= 64 && !cancelled) await wait(200);
    await wait(260 / speed);
  }
  state = { status: 'processing', percent: 100 };
  await wait(900 / speed);
  state = { status: 'done', percent: 100, file: `${job.directory}\\${job.filename}.${extension}` };
}

const routes = {
  async config() {
    await wait(200);
    return { download_dir: 'C:\\Users\\Ana\\Downloads', ffmpeg: !params.has('sinffmpeg') };
  },
  async analyze({ url }) {
    await wait(700 / speed);
    if (!/youtu|tiktok|instagram/.test(url)) fail('Usa un enlace de YouTube (incluidos Shorts), TikTok o Instagram.');
    if (url.includes('perfil')) fail('Pega el enlace de un video individual o Reel, no de un perfil o colección.');
    if (url.includes('privado')) {
      fail('No se pudo obtener el video. Revisa la URL y tu conexión. El contenido debe ser público; '
        + 'la plataforma puede exigir iniciar sesión o restringir el acceso.');
    }
    const { match, ...info } = FIXTURES.find((fixture) => url.includes(fixture.match));
    return { ...info, filename: info.title.replace(/[<>:"/\\|?*]/g, '').slice(0, 150) };
  },
  async download(job) {
    await wait(150);
    if (job.url.includes('existe') && !job.overwrite) return { exists: `${job.filename}.mp4` };
    cancelled = false;
    state = { status: 'starting', percent: 0 };
    run(job);
    return { started: true };
  },
  async progress() {
    return { ...state };
  },
  async cancel() {
    cancelled = true;
    return { ok: true };
  },
  async open(body) {
    console.info('[motor simulado] abrir', body);
    return { ok: true };
  },
};

if (params.has('historial')) {
  const days = (count) => new Date(Date.now() - count * 86400000).toISOString();
  localStorage.setItem('scripttube-history', JSON.stringify(
    FIXTURES.map((fixture, index) => ({
      title: fixture.title,
      channel: fixture.channel,
      platform: fixture.platform,
      thumbnail: fixture.thumbnail,
      duration: fixture.duration,
      format: index % 2 ? 'audio' : 'video',
      file: `C:\\Users\\Ana\\Downloads\\${fixture.title.slice(0, 60)}.${index % 2 ? 'mp3' : 'mp4'}`,
      date: days(index),
    })),
  ));
}

window.desktop = {
  request: (route, body) => routes[route](body),
  chooseFolder: async () => 'D:\\Música y videos\\Guardados de ScriptTube',
};
