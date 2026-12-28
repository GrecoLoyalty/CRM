// Reparte los reels de una marca en 30 días. Cada video sale en todas sus
// redes, pero en días distintos, para que ninguna se vea repetida.

export const REDES = ["Instagram", "Facebook", "TikTok"] as const;
export const DIAS_CAMPANA = 30;
const HORA = "18:00:00-06:00"; // hora del centro de México, sin horario de verano
const DIA_MS = 86_400_000;

export interface PublicacionCampana {
  id: string;
  /** Orden de llegada del reel: el más antiguo sale primero. */
  orden: number;
  plataforma: string;
  /** Día en México, AAAA-MM-DD. */
  dia: string;
  /** false: ya se publicó, alguien la tomó, la movieron a mano o ya es inminente. */
  movible: boolean;
}

const numero = (dia: string) => Date.parse(`${dia}T00:00:00Z`) / DIA_MS;
const texto = (n: number) => new Date(n * DIA_MS).toISOString().slice(0, 10);

export function repartirCampana(publicaciones: PublicacionCampana[], hoy: string): { id: string; fecha: string }[] {
  const base = numero(hoy);
  const redes = [...new Set(publicaciones.map((p) => p.plataforma))].sort((a, b) => {
    const i = (r: string) => ((REDES as readonly string[]).indexOf(r) + 1 || 99);
    return i(a) - i(b) || a.localeCompare(b);
  });

  return redes.flatMap((red, k) => {
    const deRed = publicaciones.filter((p) => p.plataforma === red);
    const fijos = deRed.filter((p) => !p.movible).map((p) => numero(p.dia) - base);
    const porOrden = deRed.filter((p) => p.movible).sort((a, b) => a.orden - b.orden);
    const n = porOrden.length;
    if (n === 0) return [];

    // Cada red empieza en un video distinto: el mismo reel no coincide entre redes.
    const giro = Math.round((k * n) / redes.length) % n;
    const fila = [...porOrden.slice(giro), ...porOrden.slice(0, giro)];

    // Si acaba de salir algo en esta red (o sale mañana), se respeta el espacio.
    const recientes = fijos.filter((d) => d <= 1);
    const ultimo = recientes.length ? Math.max(...recientes) : null;
    let paso = DIAS_CAMPANA / n;
    let inicio = 1 + (k * paso) / redes.length;
    if (ultimo !== null) {
      paso = DIAS_CAMPANA / (n + 1);
      inicio = Math.max(inicio, ultimo + paso);
      paso = (DIAS_CAMPANA + 1 - inicio) / n;
    }

    const ocupados = new Set(fijos);
    return fila.map((p, j) => {
      let dia = Math.min(DIAS_CAMPANA, Math.max(1, Math.floor(inicio + j * paso)));
      if (ocupados.has(dia)) {
        // El día libre más cercano; si el mes está lleno, se comparte el día.
        for (let d = 1; d < DIAS_CAMPANA; d++) {
          const libre = [dia + d, dia - d].find((x) => x >= 1 && x <= DIAS_CAMPANA && !ocupados.has(x));
          if (libre !== undefined) {
            dia = libre;
            break;
          }
        }
      }
      ocupados.add(dia);
      return { id: p.id, fecha: new Date(`${texto(base + dia)}T${HORA}`).toISOString() };
    });
  });
}
