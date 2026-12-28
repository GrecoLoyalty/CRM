import { rutaFabrica } from "@/lib/fabrica";
import { tieneDrive } from "@/lib/google/drive";
import { REDES } from "@/lib/campana";

export const dynamic = "force-dynamic";

// Lo que la fábrica necesita para llenar su ventana de envío y saber en qué va cada reel.
export const GET = rutaFabrica(async ({ admin, perfilId, nombre }) => {
  const [drive, marcas, personas, reels] = await Promise.all([
    tieneDrive(perfilId),
    admin.from("marcas").select("id, nombre").eq("activa", true).order("nombre"),
    admin.from("perfiles").select("id, nombre_completo, role, depto").eq("activo", true).order("nombre_completo"),
    admin
      .from("reels")
      .select("origen_id, publicaciones(plataforma, fecha_hora, estado, publicacion_url, responsable:perfiles!responsable_id(nombre_completo))")
      .eq("estado", "listo")
      .order("listo_at", { ascending: false })
      .limit(200),
  ]);
  const falla = marcas.error || personas.error || reels.error;
  if (falla) throw new Error(falla.message);
  return {
    usuario: nombre,
    drive,
    redes: REDES,
    marcas: marcas.data,
    personas: personas.data!.map((p) => ({ id: p.id, nombre: p.nombre_completo, area: p.depto || p.role })),
    reels: reels.data!.map((r) => ({
      origen_id: r.origen_id,
      publicaciones: (r.publicaciones as any[])
        .sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora))
        .map((p) => ({ red: p.plataforma, fecha: p.fecha_hora, estado: p.estado, url: p.publicacion_url, quien: p.responsable?.nombre_completo || null })),
    })),
  };
});
