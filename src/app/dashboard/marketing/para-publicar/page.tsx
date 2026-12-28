import { createClient } from "@/lib/supabase/server";
import ParaPublicarPanel from "@/components/marketing/ParaPublicarPanel";

export default async function ParaPublicarPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: avisadas } = await supabase.from("publicacion_personas").select("publicacion_id").eq("perfil_id", user.id);
  const ids = (avisadas || []).map((a) => a.publicacion_id);
  const campos = "id, marca_id, plataforma, fecha_hora, caption, hashtags, video_url, descarga_url, publicacion_url, responsable_id, reel_id, avisadas:publicacion_personas(perfil_id)";
  const ahora = Date.now();
  const pendientes = () =>
    supabase.from("publicaciones").select(campos).eq("estado", "pendiente")
      .gte("fecha_hora", new Date(ahora - 30 * 86_400_000).toISOString())
      .lte("fecha_hora", new Date(ahora + 45 * 86_400_000).toISOString());
  const [mias, porTomar, marcas] = await Promise.all([
    pendientes().eq("responsable_id", user.id),
    ids.length ? pendientes().is("responsable_id", null).in("id", ids) : Promise.resolve({ data: [], error: null }),
    supabase.from("marcas").select("id, nombre, color"),
  ]);
  const falla = mias.error || porTomar.error || marcas.error;
  if (falla) {
    console.error("[marketing] No se pudieron cargar los pendientes de publicación:", falla.message);
    throw new Error("No se pudieron cargar tus pendientes de publicación.");
  }
  const publicaciones = [...(mias.data || []), ...(porTomar.data || [])]
    .map(({ avisadas: personas, ...p }: any) => ({ ...p, compartida: personas.length > 1 }))
    .sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora));
  return <ParaPublicarPanel publicaciones={publicaciones} marcas={marcas.data || []} />;
}
