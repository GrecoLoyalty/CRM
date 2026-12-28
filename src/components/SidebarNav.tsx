"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Icon from "@/components/ui/Icon";
import InstalarApp from "@/components/InstalarApp";
import { NAV_POR_ROL, itemsDeRol, resolverActivo } from "@/lib/navegacion";
import { useMensajes } from "@/components/mensajes/MensajesProvider";
import { olvidarDispositivo } from "@/lib/push-cliente";
import Avatar from "@/components/mensajes/Avatar";
import type { Perfil } from "@/lib/types";
import clsx from "clsx";

const ROL: Record<string, string> = {
  root: "Administrador",
  ceo: "Dirección",
  vendedor: "Ventas",
  analista: "Análisis",
  marketing: "Marketing",
  produccion: "Producción",
};

export default function SidebarNav({
  perfil,
  compacta = false,
  onNavigate,
}: {
  perfil: Perfil;
  /** Solo íconos: deja más espacio al trabajo sin perder la navegación. */
  compacta?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const grupos = NAV_POR_ROL[perfil.role] || [];
  const activo = resolverActivo(pathname, itemsDeRol(perfil.role));
  const { totalNoLeidos } = useMensajes();
  const lista = useRef<HTMLDivElement>(null);
  const [marca, setMarca] = useState<{ top: number; height: number } | null>(null);

  // Una sola pastilla que se desliza hasta la sección activa.
  useLayoutEffect(() => {
    const el = lista.current?.querySelector<HTMLElement>("[aria-current=page]");
    setMarca(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
  }, [activo, compacta, perfil.role]);

  async function logout() {
    // Que este dispositivo deje de recibir avisos de quien ya salió.
    await olvidarDispositivo();
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="cristal h-full flex flex-col rounded-3xl overflow-hidden">
      <Link
        href="/dashboard"
        onClick={onNavigate}
        className={clsx("flex items-center gap-3 px-4 h-16 shrink-0", compacta && "justify-center px-0")}
        aria-label="Ir al inicio"
      >
        <span className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center font-display font-bold text-xl text-base-950 shrink-0">
          G
        </span>
        {!compacta && (
          <span className="min-w-0 leading-none">
            <span className="block font-display font-semibold text-lg text-gray-50">GRESANOVA</span>
            <span className="block text-[11px] text-gray-400 mt-1">Arquitectos de negocios</span>
          </span>
        )}
      </Link>

      <nav className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-3" aria-label="Principal">
        <div ref={lista} className="relative">
          {marca && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 rounded-xl bg-gray-100/10 border border-gray-100/10 transition-[transform,height] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ transform: `translateY(${marca.top}px)`, height: marca.height, top: 0 }}
            />
          )}
          {grupos.map((grupo, gi) => (
            <div key={grupo.titulo ?? gi} className={gi > 0 ? "mt-4" : ""}>
              {grupo.titulo &&
                (compacta ? (
                  <span className="block h-px bg-gray-100/10 mx-3 mb-2" />
                ) : (
                  <p className="px-3 mb-1 text-xs text-gray-500">{grupo.titulo}</p>
                ))}
              {grupo.items.map((item) => {
                const enSeccion = activo === item.href || item.children?.some((c) => c.href === activo);
                return (
                  <div key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={compacta ? item.label : undefined}
                      aria-label={compacta ? item.label : undefined}
                      aria-current={activo === item.href ? "page" : undefined}
                      className={clsx(
                        "relative flex items-center gap-3 rounded-xl px-3 h-10 text-sm transition-colors",
                        compacta && "justify-center px-0",
                        enSeccion ? "text-gray-50 font-medium" : "text-gray-300 hover:text-gray-50 hover:bg-gray-100/5"
                      )}
                    >
                      <Icon name={item.icon} className={clsx("w-[19px] h-[19px] shrink-0", enSeccion ? "text-accent" : "text-gray-400")} />
                      {!compacta && <span className="truncar flex-1">{item.label}</span>}
                      {item.href === "/dashboard/mensajes" && totalNoLeidos > 0 && (
                        <span
                          className={clsx(
                            "min-w-5 h-5 px-1.5 rounded-full bg-signal-ok text-base-950 text-[11px] font-bold flex items-center justify-center tabular-nums",
                            compacta && "absolute top-0 right-1"
                          )}
                        >
                          {totalNoLeidos > 99 ? "99+" : totalNoLeidos}
                        </span>
                      )}
                    </Link>
                    {enSeccion && item.children && !compacta && (
                      <div className="ml-[21px] my-1 border-l border-gray-100/10 pl-3">
                        {item.children.map((hijo) => (
                          <Link
                            key={hijo.href}
                            href={hijo.href}
                            onClick={onNavigate}
                            aria-current={activo === hijo.href ? "page" : undefined}
                            className={clsx(
                              "relative flex items-center h-8 px-3 rounded-lg text-[13px]",
                              activo === hijo.href ? "text-accent-soft font-medium" : "text-gray-400 hover:text-gray-100"
                            )}
                          >
                            {hijo.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </nav>

      <InstalarApp compacta={compacta} className={clsx("shrink-0 px-2.5 pb-1", compacta && "flex justify-center")} />

      <div className={clsx("shrink-0 border-t border-gray-100/10 p-2.5", compacta ? "flex flex-col items-center gap-1" : "flex items-center gap-2")}>
        <Avatar nombre={perfil.nombre_completo || "?"} url={perfil.avatar_url} className="w-9 h-9" />
        {!compacta && (
          <div className="min-w-0 flex-1">
            <p className="text-sm text-gray-50 truncar">{perfil.nombre_completo}</p>
            <p className="text-xs text-gray-400">{ROL[perfil.role] || perfil.role}</p>
          </div>
        )}
        <Link href="/dashboard/integraciones" onClick={onNavigate} className="p-2 text-gray-400 hover:text-gray-50" aria-label="Integraciones" title="Integraciones">
          <Icon name="ajustes" className="w-[18px] h-[18px]" />
        </Link>
        <button onClick={logout} className="p-2 text-gray-400 hover:text-gray-50" aria-label="Cerrar sesión" title="Cerrar sesión">
          <Icon name="salir" className="w-[18px] h-[18px]" />
        </button>
      </div>
    </aside>
  );
}
