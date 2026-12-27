"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import SidebarNav from "@/components/SidebarNav";
import BarraMovil from "@/components/BarraMovil";
import Buscador from "@/components/Buscador";
import LuzCursor from "@/components/LuzCursor";
import BannerUrgencia from "@/components/BannerUrgencia";
import NotificacionesBell from "@/components/shared/NotificacionesBell";
import ChatWidget from "@/components/shared/ChatWidget";
import MensajesProvider from "@/components/mensajes/MensajesProvider";
import PanelMensajes from "@/components/mensajes/PanelMensajes";
import ActivarAvisos from "@/components/mensajes/ActivarAvisos";
import Icon from "@/components/ui/Icon";
import { useSesionPing } from "@/hooks/useSesionPing";
import { tituloDeRuta } from "@/lib/navegacion";
import type { Perfil } from "@/lib/types";
import clsx from "clsx";

export default function DashboardShell({
  perfil,
  userId,
  banners,
  children,
}: {
  perfil: Perfil;
  userId: string;
  banners: any[];
  children: React.ReactNode;
}) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [compacta, setCompacta] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const pathname = usePathname();
  // La mensajería ocupa toda la pantalla, sin márgenes ni scroll de página.
  const enMensajes = pathname === "/dashboard/mensajes";
  useSesionPing();

  useEffect(() => {
    try {
      setCompacta(window.localStorage.getItem("crm-sidebar-hidden") === "true");
    } catch {}
    function atajo(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBuscando((b) => !b);
      }
    }
    window.addEventListener("keydown", atajo);
    return () => window.removeEventListener("keydown", atajo);
  }, []);

  function alternarMenu() {
    const siguiente = !compacta;
    setCompacta(siguiente);
    try {
      window.localStorage.setItem("crm-sidebar-hidden", String(siguiente));
    } catch {}
  }

  return (
    <MensajesProvider userId={userId} sonidoInicial={perfil.sonido_notificaciones !== false}>
      <LuzCursor />
      <div className={clsx("flex", enMensajes ? "h-[100dvh] overflow-hidden" : "min-h-screen")}>
        {menuAbierto && (
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-base-950/70 z-50 md:hidden animate-fade-in"
            onClick={() => setMenuAbierto(false)}
          />
        )}

        {/* Menú: cajón en el celular, panel de cristal fijo en computadora */}
        <div
          className={clsx(
            "fixed inset-y-0 left-0 z-50 w-72 p-3 transition-[transform,width,visibility] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
            "md:sticky md:top-0 md:z-30 md:h-[100dvh] md:shrink-0 md:translate-x-0 md:visible md:pr-0",
            menuAbierto ? "translate-x-0" : "-translate-x-full invisible",
            compacta ? "md:w-[84px]" : "md:w-64"
          )}
        >
          <SidebarNav perfil={perfil} compacta={compacta && !menuAbierto} onNavigate={() => setMenuAbierto(false)} />
        </div>

        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <header className="sticky top-0 z-30 px-3 pt-3">
            <div className="cristal rounded-2xl flex items-center gap-2 px-2.5 h-14">
              <button
                onClick={alternarMenu}
                className="hidden md:inline-flex p-2 rounded-lg text-gray-300 hover:text-gray-50 hover:bg-gray-100/5"
                aria-label={compacta ? "Ampliar menú" : "Reducir menú a íconos"}
                title={compacta ? "Ampliar menú" : "Reducir menú"}
              >
                <Icon name="panel" className="w-5 h-5" />
              </button>
              <p className="pl-2 md:pl-0 font-medium text-gray-50 truncar flex-1">{tituloDeRuta(pathname, perfil.role)}</p>
              <button
                onClick={() => setBuscando(true)}
                className="flex items-center gap-2 h-10 px-3 rounded-xl bg-gray-100/5 hover:bg-gray-100/10 text-sm text-gray-300 transition-colors"
                aria-label="Buscar"
              >
                <Icon name="buscar" className="w-[18px] h-[18px]" />
                <span className="hidden sm:inline lg:pr-12">Buscar</span>
                <kbd className="hidden lg:inline text-xs text-gray-400 font-body">Ctrl K</kbd>
              </button>
              <NotificacionesBell userId={userId} />
            </div>
          </header>

          <ActivarAvisos />

          <main className={clsx("flex-1", enMensajes && "min-h-0 flex flex-col")}>
            {banners.length > 0 && <BannerUrgencia banners={banners} />}
            <div
              className={
                enMensajes
                  ? "flex-1 min-h-0 m-3 max-md:mb-[5.75rem] rounded-2xl overflow-hidden border border-base-600"
                  : "max-w-[1600px] mx-auto p-4 md:p-6 lg:p-8 max-md:pb-28 md:pb-28"
              }
            >
              {children}
            </div>
          </main>
        </div>

        <BarraMovil perfil={perfil} onMenu={() => setMenuAbierto(true)} />
        <ChatWidget userId={userId} ocultarBoton={enMensajes} />
        {!enMensajes && <PanelMensajes />}
        {buscando && <Buscador role={perfil.role} onCerrar={() => setBuscando(false)} />}
      </div>
    </MensajesProvider>
  );
}
