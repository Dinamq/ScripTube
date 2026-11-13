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

// Contenido inventado: títulos, canales y miniaturas dibujadas aquí, sin material de terceros.
const art = (body) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">${body}</svg>`)}`;

const FIXTURES = [
  {
    match: 'tiktok',
    title: 'Receta de tortilla de patatas en 60 segundos',
    channel: '@cocinaconluis',
    duration: '1:02',
    platform: 'TikTok',
    thumbnail: art(
      '<rect width="640" height="360" fill="#f58a1f"/><circle cx="320" cy="190" r="150" fill="#3a2a1f"/>'
        + '<circle cx="320" cy="180" r="128" fill="#f7c531"/><circle cx="270" cy="150" r="22" fill="#e9a91f"/>'
        + '<circle cx="372" cy="214" r="30" fill="#e9a91f"/><circle cx="352" cy="132" r="14" fill="#e9a91f"/>',
    ),
  },
  {
    match: 'instagram',
    title: 'Atardecer en la playa de la Caleta',
    channel: '@sur.fotos',
    duration: '0:27',
    platform: 'Instagram',
    thumbnail: art(
      '<rect width="640" height="360" fill="#f58a1f"/><rect width="640" height="120" fill="#d92d26"/>'
        + '<circle cx="320" cy="230" r="86" fill="#f7c531"/><rect y="230" width="640" height="130" fill="#1f8f8a"/>'
        + '<rect x="200" y="262" width="240" height="8" fill="#f7c531"/><rect x="250" y="292" width="140" height="8" fill="#f7c531"/>',
    ),
  },
  {
    match: 'largo',
    title:
      'Concierto acústico completo en directo desde la Sala Verde con todos los invitados especiales de la gira de otoño (versión extendida remasterizada)',
    channel: 'Sala Verde Conciertos y Grabaciones en Directo',
    duration: '1:42:10',
    platform: 'YouTube',
    thumbnail: art(
      '<rect width="640" height="360" fill="#17141c"/><polygon points="140,0 200,0 300,300 120,300" fill="#39b6a8" opacity=".55"/>'
        + '<polygon points="440,0 500,0 520,300 340,300" fill="#f7c531" opacity=".45"/>'
        + '<rect y="290" width="640" height="70" fill="#2c2735"/><circle cx="320" cy="250" r="34" fill="#f4f3f7"/>'
        + '<rect x="290" y="282" width="60" height="70" rx="8" fill="#f4f3f7"/>',
    ),
  },
  {
    match: 'bici',
    title: 'Ruta en bici por la sierra de Grazalema',
    channel: 'Pedalea Sur',
    duration: '12:48',
    platform: 'YouTube',
    thumbnail: art(
      '<rect width="640" height="360" fill="#9fe0cf"/><polygon points="0,300 170,110 300,260 420,140 640,320 640,360 0,360" fill="#1f8f8a"/>'
        + '<polygon points="170,110 205,150 140,150" fill="#f4f3f7"/><polygon points="420,140 455,175 390,175" fill="#f4f3f7"/>'
        + '<rect y="318" width="640" height="42" fill="#3a2a1f"/><circle cx="520" cy="70" r="34" fill="#f7c531"/>',
    ),
  },
  {
    match: 'pan',
    title: 'Pan casero sin amasar en 3 pasos',
    channel: '@hornodecasa',
    duration: '0:48',
    platform: 'Instagram',
    thumbnail: art(
      '<rect width="640" height="360" fill="#f7c531"/><ellipse cx="320" cy="210" rx="190" ry="96" fill="#b8552f"/>'
        + '<ellipse cx="320" cy="196" rx="170" ry="78" fill="#d9813a"/><rect x="230" y="160" width="40" height="10" rx="5" fill="#f7c531" transform="rotate(-25 250 165)"/>'
        + '<rect x="300" y="160" width="40" height="10" rx="5" fill="#f7c531" transform="rotate(-25 320 165)"/>'
        + '<rect x="370" y="160" width="40" height="10" rx="5" fill="#f7c531" transform="rotate(-25 390 165)"/>',
    ),
  },
  {
    match: 'charla',
    title: 'Charla: cómo empezar a correr sin lesionarse',
    channel: 'Club Corredores del Sur',
    duration: '18:05',
    platform: 'YouTube',
    thumbnail: art(
      '<rect width="640" height="360" fill="#1f8f8a"/><rect y="250" width="640" height="110" fill="#d92d26"/>'
        + '<rect y="290" width="640" height="6" fill="#f4f3f7"/><rect y="326" width="640" height="6" fill="#f4f3f7"/>'
        + '<circle cx="330" cy="110" r="30" fill="#f4f3f7"/><rect x="306" y="146" width="48" height="90" rx="20" fill="#f4f3f7"/>',
    ),
  },
  {
    match: '',
    title: 'Cómo afinar una guitarra en 2 minutos',
    channel: 'Guitarra Fácil',
    duration: '2:14',
    platform: 'YouTube',
    thumbnail: art(
      '<rect width="640" height="360" fill="#2c2735"/><rect x="330" y="166" width="300" height="28" fill="#c98a3d"/>'
        + '<rect x="600" y="152" width="40" height="56" rx="6" fill="#3a2a1f"/><circle cx="250" cy="180" r="120" fill="#c98a3d"/>'
        + '<circle cx="170" cy="180" r="96" fill="#c98a3d"/><circle cx="240" cy="180" r="34" fill="#17141c"/>'
        + '<rect x="120" y="172" width="510" height="3" fill="#f4f3f7"/><rect x="120" y="186" width="510" height="3" fill="#f4f3f7"/>',
    ),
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
