// El navegador avisa una sola vez, a veces antes de que cargue React:
// se guarda desde <head> para poder ofrecerlo después con un botón.
export const GUION_INSTALACION = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__instalacion=e;dispatchEvent(new Event("gresanova:instalable"))});addEventListener("appinstalled",function(){window.__instalacion=null;dispatchEvent(new Event("gresanova:instalable"))});`;
