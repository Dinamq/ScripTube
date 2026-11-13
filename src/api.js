/** Puente con el motor de descarga; solo existe dentro de la ventana de escritorio. */
export const api = (route, body) => window.desktop.request(route, body);

export const chooseFolder = () => window.desktop.chooseFolder();
