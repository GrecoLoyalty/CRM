"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { useMensajes } from "@/components/mensajes/MensajesProvider";
import { barraMovil, resolverActivo } from "@/lib/navegacion";
import type { Perfil } from "@/lib/types";
import clsx from "clsx";

// Barra inferior del celular, al alcance del pulgar.
export default function BarraMovil({ perfil, onMenu }: { perfil: Perfil; onMenu: () => void }) {
  const pathname = usePathname();
  const { totalNoLeidos } = useMensajes();
  const items = barraMovil(perfil);
  const activo = resolverActivo(pathname, items);
  const clase = "relative flex-1 flex flex-col items-center justify-center gap-1 h-14 rounded-2xl text-[11px] transition-colors";

  return (
    <nav
      aria-label="Accesos rápidos"
      className="md:hidden fixed inset-x-3 z-40 cristal rounded-3xl flex p-1"
      style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={activo === item.href ? "page" : undefined}
          className={clsx(clase, activo === item.href ? "bg-gray-100/10 text-gray-50" : "text-gray-300")}
        >
          <Icon name={item.icon} className={clsx("w-[22px] h-[22px]", activo === item.href && "text-accent")} />
          {item.label}
          {item.href === "/dashboard/mensajes" && totalNoLeidos > 0 && (
            <span className="absolute top-1 left-1/2 ml-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-signal-urgent text-base-950 text-[11px] font-bold flex items-center justify-center">
              {totalNoLeidos > 99 ? "99+" : totalNoLeidos}
            </span>
          )}
        </Link>
      ))}
      <button onClick={onMenu} className={clsx(clase, "text-gray-300")}>
        <Icon name="menu" className="w-[22px] h-[22px]" />
        Menú
      </button>
    </nav>
  );
}
