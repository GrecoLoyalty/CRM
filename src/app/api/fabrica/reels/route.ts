import { ErrorFabrica, rutaFabrica } from "@/lib/fabrica";
import { abrirSubida, SinDrive } from "@/lib/google/drive";
import { REDES } from "@/lib/campana";

export const dynamic = "force-dynamic";

const MAX_BYTES = 300 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const lista = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(String))] : []);

// Paso 1: registra el reel y devuelve adónde subir el video en Drive.
export const POST = rutaFabrica(async ({ admin, perfilId }, req) => {
  const d = await req.json().catch(() => ({}));
  const origen = String(d.origen_id || "");
  const titulo = String(d.titulo || "").trim().slice(0, 200);
  const bytes = Number(d.bytes);
  const personas = lista(d.personas).filter((id) => UUID.test(id));
  const plataformas = lista(d.redes).filter((r) => (REDES as readonly string[]).includes(r));
  if (!/^[a-z0-9-]{1,60}\/[\d-]{8,20}b*$/.test(origen) || !titulo) throw new ErrorFabrica("El reel llegó incompleto.");
  if (!Number.isInteger(bytes) || bytes < 1 || bytes > MAX_BYTES) throw new ErrorFabrica("El video pesa demasiado (máximo 300 MB).");
  if (!plataformas.length) throw new ErrorFabrica("Elige al menos una red social.");
  if (!UUID.test(String(d.marca_id))) throw new ErrorFabrica("Elige la marca del CRM.");

  const [{ data: marca }, { data: activas }, { data: previo }] = await Promise.all([
    admin.from("marcas").select("id, nombre, drive_carpeta_id").eq("id", d.marca_id).eq("activa", true).maybeSingle(),
    admin.from("perfiles").select("id").in("id", personas).eq("activo", true),
    admin.from("reels").select("estado").eq("origen_id", origen).maybeSingle(),
  ]);
  if (previo?.estado === "listo") return { ya_estaba: true };
  if (!marca) throw new ErrorFabrica("Esa marca ya no está activa en el CRM. Elige otra.");
  if (!activas?.length) throw new ErrorFabrica("Elige al menos una persona activa para avisarle.");

  const { error } = await admin.from("reels").upsert(
    {
      origen_id: origen,
      marca_id: marca.id,
      titulo,
      descripcion: String(d.descripcion || "").trim().slice(0, 4000),
      hashtags: lista(d.hashtags).map((h) => h.trim().replace(/^#/, "")).filter(Boolean).slice(0, 30),
      plataformas,
      personas: activas.map((p) => p.id),
      tamano_bytes: bytes,
      creado_por: perfilId,
    },
    { onConflict: "origen_id" }
  );
  if (error) throw new Error(error.message);

  try {
    const nombre = `${marca.nombre} - ${titulo} (${origen.split("/")[1]}).mp4`.replace(/[\\/:*?"<>|]/g, "");
    return { subida: await abrirSubida(perfilId, marca, { nombre, descripcion: titulo, bytes }) };
  } catch (err: any) {
    throw new ErrorFabrica(err.message, err instanceof SinDrive ? 409 : 502);
  }
});
