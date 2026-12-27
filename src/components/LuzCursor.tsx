"use client";

import { useEffect } from "react";

// Le dice a la tarjeta bajo el cursor dónde está el mouse; la luz la dibuja
// el CSS (.card::after). Un solo listener para toda la app.
export default function LuzCursor() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let cuadro = 0;
    function mover(e: PointerEvent) {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => {
        const tarjeta = (e.target as Element | null)?.closest?.<HTMLElement>(".card, .card-neon");
        if (!tarjeta) return;
        const caja = tarjeta.getBoundingClientRect();
        tarjeta.style.setProperty("--x", `${e.clientX - caja.left}px`);
        tarjeta.style.setProperty("--y", `${e.clientY - caja.top}px`);
      });
    }
    window.addEventListener("pointermove", mover, { passive: true });
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener("pointermove", mover);
    };
  }, []);
  return null;
}
