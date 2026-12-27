// El servidor corre en UTC: a las 6 pm en Morelos ya sería "mañana".
const ZONA = "America/Mexico_City";

/** Fecha de hoy (o de hoy + días) en Morelos, como "2026-12-27". */
export function hoyMx(masDias = 0) {
  const [a, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date()).split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + masDias)).toISOString().slice(0, 10);
}

export function horaMx() {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: ZONA, hour: "numeric", hourCycle: "h23" }).format(new Date()));
}

/** "vie 3 ene" a partir de "2027-01-03", sin correrse de día. */
export function fechaCorta(fecha: string) {
  return new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${fecha.slice(0, 10)}T12:00:00Z`))
    .replace(/[.,]/g, "");
}

export function horaCorta(iso: string) {
  return new Intl.DateTimeFormat("es-MX", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: ZONA }).format(new Date(iso));
}
