import { createServiceClient } from "@/lib/supabase/server";
import { obtenerAccessTokenValido, estadoConexionGoogle } from "./tokens";

// drive.file: el CRM solo ve y maneja las carpetas y videos que él mismo creó,
// nunca el resto del Drive.
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3/files";
const CARPETA = "application/vnd.google-apps.folder";
const CARPETA_RAIZ = "Reels GRESANOVA (CRM)";

export class SinDrive extends Error {}

export async function tieneDrive(perfilId: string) {
  const conexion = await estadoConexionGoogle(perfilId);
  return Boolean(conexion?.scope?.split(" ").includes(DRIVE_SCOPE));
}

async function acceso(perfilId: string) {
  const token = (await tieneDrive(perfilId)) ? await obtenerAccessTokenValido(perfilId) : null;
  if (!token) throw new SinDrive("Falta conectar Google Drive. En el CRM entra a Integraciones y toca “Conectar Drive”.");
  return token;
}

async function pedir(token: string, url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8", ...init.headers },
    cache: "no-store",
  });
  if (res.ok) return res;
  const detalle = await res.text();
  console.error("[drive]", res.status, detalle.slice(0, 500));
  if (res.status === 404) throw new Error("NO_EXISTE");
  if (/accessNotConfigured|has not been used in project/i.test(detalle)) {
    throw new Error("Falta activar la API de Google Drive en Google Cloud. Los pasos están en GOOGLE_SETUP.md.");
  }
  if (/storageQuotaExceeded/i.test(detalle)) throw new Error("La cuenta de Google Drive ya no tiene espacio.");
  throw new Error("Google Drive no aceptó el archivo. Se volverá a intentar.");
}

async function carpetaViva(token: string, id: string | null) {
  if (!id) return false;
  try {
    const res = await pedir(token, `${API}/${encodeURIComponent(id)}?fields=trashed`);
    return !(await res.json()).trashed;
  } catch (err: any) {
    // Se borró o es de otra cuenta de Google: se crea de nuevo.
    if (err.message === "NO_EXISTE") return false;
    throw err;
  }
}

async function crearCarpeta(token: string, nombre: string, dentroDe?: string): Promise<string> {
  const res = await pedir(token, `${API}?fields=id`, {
    method: "POST",
    body: JSON.stringify({ name: nombre, mimeType: CARPETA, ...(dentroDe ? { parents: [dentroDe] } : {}) }),
  });
  return (await res.json()).id;
}

// Una carpeta por marca. Se guarda su id, así que el equipo la puede mover o
// renombrar en Drive (por ejemplo, dentro de la carpeta del cliente).
async function carpetaDeMarca(token: string, marca: { id: string; nombre: string; drive_carpeta_id: string | null }) {
  if (await carpetaViva(token, marca.drive_carpeta_id)) return marca.drive_carpeta_id!;
  const consulta = new URLSearchParams({
    q: `name = '${CARPETA_RAIZ}' and mimeType = '${CARPETA}' and trashed = false`,
    fields: "files(id)",
    pageSize: "1",
  });
  const encontradas = (await (await pedir(token, `${API}?${consulta}`)).json()).files || [];
  const raiz = encontradas[0]?.id || (await crearCarpeta(token, CARPETA_RAIZ));
  const id = await crearCarpeta(token, marca.nombre, raiz);
  await createServiceClient().from("marcas").update({ drive_carpeta_id: id }).eq("id", marca.id);
  return id;
}

/** Abre una subida en Drive. La fábrica manda el video directo a esa dirección, sin pasar por el CRM. */
export async function abrirSubida(
  perfilId: string,
  marca: { id: string; nombre: string; drive_carpeta_id: string | null },
  archivo: { nombre: string; descripcion: string; bytes: number }
) {
  const token = await acceso(perfilId);
  const carpeta = await carpetaDeMarca(token, marca);
  const res = await pedir(token, "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", {
    method: "POST",
    headers: { "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(archivo.bytes) },
    body: JSON.stringify({ name: archivo.nombre, description: archivo.descripcion, parents: [carpeta], mimeType: "video/mp4" }),
  });
  const destino = res.headers.get("location");
  if (!destino) throw new Error("Google Drive no abrió la subida. Se volverá a intentar.");
  return destino;
}

/** Comprueba que el video llegó completo y permite verlo a quien tenga el enlace. */
export async function publicarArchivo(perfilId: string, archivoId: string, bytes: number) {
  const token = await acceso(perfilId);
  const url = `${API}/${encodeURIComponent(archivoId)}`;
  const archivo = await (await pedir(token, `${url}?fields=id,size,trashed,mimeType`)).json();
  if (archivo.trashed || Number(archivo.size) !== bytes) throw new Error("El video no llegó completo a Drive. Se volverá a intentar.");
  await pedir(token, `${url}/permissions`, { method: "POST", body: JSON.stringify({ role: "reader", type: "anyone" }) });
  return {
    video: `https://drive.google.com/file/d/${archivo.id}/view`,
    descarga: `https://drive.google.com/uc?export=download&id=${archivo.id}`,
  };
}
