import type { Seguimiento } from "@/lib/types";

export const SEMAFORO: { id: Seguimiento; label: string; punto: string; chip: string }[] = [
  { id: "pendiente", label: "Pendiente", punto: "bg-gray-400", chip: "bg-base-600 text-gray-200" },
  { id: "no_contesto", label: "No contestó", punto: "bg-signal-warn", chip: "bg-signal-warn/15 text-signal-warn" },
  { id: "contesto", label: "Contestó", punto: "bg-signal-info", chip: "bg-signal-info/15 text-signal-info" },
  { id: "en_proceso", label: "En proceso", punto: "bg-accent", chip: "bg-accent/15 text-accent-soft" },
  { id: "ganado", label: "Venta cerrada", punto: "bg-signal-ok", chip: "bg-signal-ok/15 text-signal-ok" },
  { id: "no_interesado", label: "No le interesó", punto: "bg-signal-urgent", chip: "bg-signal-urgent/15 text-signal-urgent" },
  { id: "ya_no_contesto", label: "Ya no contestó", punto: "bg-purple-500", chip: "bg-purple-500/15 text-purple-300" },
];

export const semaforo = (id: Seguimiento) => SEMAFORO.find((s) => s.id === id) || SEMAFORO[0];

/** Diez dígitos nacionales, o null si el número está incompleto. */
export function telefonoLimpio(telefono: string | null | undefined) {
  const digitos = (telefono || "").replace(/\D/g, "");
  const nacional = digitos.length > 10 && digitos.startsWith("52") ? digitos.slice(-10) : digitos;
  return nacional.length === 10 ? nacional : null;
}

export function enlaceWhatsApp(telefono: string, vendedor: string) {
  const texto = `Hola, buenos días. Soy ${vendedor.split(" ")[0]} de Gresanova. Ayudamos a negocios de Morelos con páginas web, tiendas virtuales, redes y contenido. Estamos dando una asesoría gratuita para mostrarle cómo mejorar su presencia en internet y atraer más clientes. ¿Con quién del área de ventas o marketing puedo hablar?`;
  return `https://wa.me/52${telefono}?text=${encodeURIComponent(texto)}`;
}

// ---------------------------------------------------------------------
// Importación: CSV guardado de Excel o celdas pegadas (separadas por tabulador)
// ---------------------------------------------------------------------
export interface FilaProspecto {
  empresa: string;
  [campo: string]: string;
}

const COLUMNAS: Record<string, string[]> = {
  empresa: ["empresa", "negocio", "nombre del negocio", "nombre de la empresa", "nombre"],
  contacto: ["contacto", "nombre del contacto", "nombre contacto", "encargado"],
  telefono: ["telefono", "tel", "celular", "whatsapp", "numero", "telefono (google maps)"],
  email: ["email", "correo", "correo electronico", "e-mail"],
  giro: ["giro", "categoria", "industria"],
  zona: ["zona", "municipio", "colonia", "ciudad"],
  direccion: ["direccion", "domicilio"],
  prioridad: ["prioridad"],
  seguimiento: ["seguimiento", "estatus", "estado", "status"],
  necesidad: ["necesidad", "necesidad detectada", "servicio a ofrecer", "oferta de entrada", "oferta"],
  notas: ["notas", "notas / observaciones", "observaciones", "nota"],
  origen: ["origen", "fuente"],
};

const ESTATUS: Record<string, Seguimiento> = {
  "por contactar": "pendiente",
  "sin respuesta": "no_contesto",
  "no contesto": "no_contesto",
  contactado: "contesto",
  contesto: "contesto",
  interesado: "en_proceso",
  cita: "en_proceso",
  "info enviada": "en_proceso",
  "en proceso": "en_proceso",
  "cotizacion enviada": "en_proceso",
  "no interesado": "no_interesado",
  "no le intereso": "no_interesado",
  descartado: "no_interesado",
  "ya no contesto": "ya_no_contesto",
};

const normal = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

function leerTabla(texto: string): string[][] {
  const limpio = texto.replace(/^\uFEFF/, "");
  const primera = limpio.slice(0, limpio.indexOf("\n") >>> 0);
  const separador = primera.includes("\t") ? "\t" : (primera.match(/;/g)?.length || 0) > (primera.match(/,/g)?.length || 0) ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let entreComillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (entreComillas) {
      if (c !== '"') celda += c;
      else if (limpio[i + 1] === '"') celda += limpio[++i];
      else entreComillas = false;
    } else if (c === '"' && celda === "") entreComillas = true;
    else if (c === separador) {
      fila.push(celda);
      celda = "";
    } else if (c === "\n") {
      filas.push([...fila, celda.replace(/\r$/, "")]);
      fila = [];
      celda = "";
    } else celda += c;
  }
  if (celda || fila.length) filas.push([...fila, celda]);
  return filas.filter((f) => f.some((c) => c.trim()));
}

export function leerProspectos(texto: string): { filas: FilaProspecto[]; error: string | null } {
  const tabla = leerTabla(texto);
  // Los encabezados pueden venir debajo de un título: se buscan en las primeras filas.
  let campos: (string | undefined)[] = [];
  const inicio = tabla.slice(0, 10).findIndex((fila) => {
    campos = fila.map((c) => Object.keys(COLUMNAS).find((k) => COLUMNAS[k].includes(normal(c))));
    return campos.includes("empresa") && campos.filter(Boolean).length >= 2;
  });
  if (inicio < 0) {
    return { filas: [], error: "No encontré los encabezados. La primera fila debe decir al menos “Negocio” y “Teléfono”." };
  }
  const filas = tabla.slice(inicio + 1).flatMap((celdas) => {
    const fila: FilaProspecto = { empresa: "" };
    campos.forEach((campo, i) => {
      const valor = (celdas[i] || "").trim();
      if (campo && valor && !fila[campo]) fila[campo] = valor;
    });
    if (!fila.empresa) return [];
    if (fila.prioridad) fila.prioridad = ({ a: "alta", b: "media", c: "baja" } as Record<string, string>)[normal(fila.prioridad)] || normal(fila.prioridad);
    if (fila.seguimiento) fila.seguimiento = ESTATUS[normal(fila.seguimiento)] || normal(fila.seguimiento);
    return [fila];
  });
  return { filas, error: filas.length ? null : "No encontré negocios debajo de los encabezados." };
}
