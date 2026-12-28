import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { notificarPerfilesCRM } from "@/lib/notificaciones";
import { hoyMx } from "@/lib/fecha";

export const dynamic = "force-dynamic";

// Cada mañana (vercel.json) recuerda lo que toca publicar hoy o quedó atrasado.
// La base marca cada publicación, así que llamarlo de nuevo no repite avisos.
export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (secreto && req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { data, error } = await createServiceClient().rpc("fn_recordar_publicaciones");
  if (error) {
    console.error("[cron] publicaciones:", error.message);
    return NextResponse.json({ error: "No se pudo revisar el calendario" }, { status: 500 });
  }

  const porPersona = new Map<string, { hoy: string[]; atrasadas: string[] }>();
  for (const p of data as { perfil_id: string; marca: string; plataforma: string; atrasada: boolean }[]) {
    const suyas = porPersona.get(p.perfil_id) || { hoy: [], atrasadas: [] };
    (p.atrasada ? suyas.atrasadas : suyas.hoy).push(`${p.marca} en ${p.plataforma}`);
    porPersona.set(p.perfil_id, suyas);
  }
  await Promise.all(
    [...porPersona].map(([id, s]) =>
      notificarPerfilesCRM({
        perfilIds: [id],
        tipo: "publicacion",
        titulo: s.hoy.length
          ? `Hoy toca publicar ${s.hoy.length === 1 ? "un contenido" : `${s.hoy.length} contenidos`}`
          : `Tienes ${s.atrasadas.length === 1 ? "una publicación atrasada" : `${s.atrasadas.length} publicaciones atrasadas`}`,
        mensaje: [s.hoy.join(", "), s.hoy.length && s.atrasadas.length ? `Atrasado: ${s.atrasadas.join(", ")}` : s.atrasadas.join(", ")].filter(Boolean).join(". "),
        etiqueta: `publicar-${hoyMx()}`,
        correoSoloSinPush: true,
      })
    )
  );
  return NextResponse.json({ personas: porPersona.size });
}
