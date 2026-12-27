"use client";

import Icon from "@/components/ui/Icon";

export default function BotonChatCliente({ clienteId }: { clienteId: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent("gresanova:abrir-chat-cliente", { detail: clienteId }))}
      className="btn-secondary text-sm"
    >
      <Icon name="mensajes" className="w-4 h-4" /> Chat del equipo
    </button>
  );
}
