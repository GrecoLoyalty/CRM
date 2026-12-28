import { revalidatePath } from "next/cache";
import { avisarReelListo, ErrorFabrica, repartirMarca, rutaFabrica } from "@/lib/fabrica";
import { publicarArchivo, SinDrive } from "@/lib/google/drive";

export const dynamic = "force-dynamic";

// Paso 2: el video ya está en Drive. Se programa en cada red y se avisa al equipo.
export const POST = rutaFabrica(async ({ admin, perfilId }, req) => {
  const d = await req.json().catch(() => ({}));
  const archivo = String(d.archivo_id || "");
  if (!/^[\w-]{10,100}$/.test(archivo)) throw new ErrorFabrica("Falta el archivo de Drive.");
  const { data: reel } = await admin
    .from("reels")
    .select("id, marca_id, tamano_bytes, estado")
    .eq("origen_id", String(d.origen_id || ""))
    .maybeSingle();
  if (!reel) throw new ErrorFabrica("Ese reel no está registrado en el CRM.", 404);
  if (reel.estado === "listo") return { ya_estaba: true };

  let enlaces;
  try {
    enlaces = await publicarArchivo(perfilId, archivo, Number(reel.tamano_bytes));
  } catch (err: any) {
    throw new ErrorFabrica(err.message === "NO_EXISTE" ? "El video no está en Drive. Se volverá a subir." : err.message, err instanceof SinDrive ? 409 : 502);
  }

  const { data: nuevo, error } = await admin.rpc("fn_reel_listo", {
    p_origen_id: d.origen_id,
    p_archivo_id: archivo,
    p_video_url: enlaces.video,
    p_descarga_url: enlaces.descarga,
  });
  if (error) throw new Error(error.message);
  if (nuevo) {
    await repartirMarca(reel.marca_id);
    await avisarReelListo(reel.id);
    for (const ruta of ["calendario", "para-publicar"]) revalidatePath(`/dashboard/marketing/${ruta}`);
  }
  return { listo: true };
});
