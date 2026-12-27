import clsx from "clsx";

const COLORES = ["bg-sky-700", "bg-violet-700", "bg-emerald-700", "bg-amber-700", "bg-rose-700", "bg-indigo-700"];

export default function Avatar({
  nombre,
  url,
  grupo,
  enLinea,
  className = "w-11 h-11",
}: {
  nombre: string;
  url?: string | null;
  grupo?: boolean;
  enLinea?: boolean;
  className?: string;
}) {
  const iniciales = nombre.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  const color = COLORES[[...nombre].reduce((suma, c) => suma + c.charCodeAt(0), 0) % COLORES.length];
  return (
    <span className={clsx("relative shrink-0 inline-flex", className)}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="w-full h-full rounded-full object-cover" />
      ) : (
        <span className={clsx("w-full h-full rounded-full flex items-center justify-center text-sm font-semibold text-white", color)}>
          {grupo ? "👥" : iniciales || "·"}
        </span>
      )}
      {enLinea && (
        <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-signal-ok border-2 border-base-850" title="En línea" />
      )}
    </span>
  );
}
