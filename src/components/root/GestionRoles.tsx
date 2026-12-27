"use client";

import { useState } from "react";
import { actualizarRol, actualizarDepartamentosExtra, alternarActivo, eliminarUsuario, reactivarUsuario } from "@/app/dashboard/root/actions";
import type { Perfil } from "@/lib/types";

const ROLES = ["root", "ceo", "marketing", "analista", "vendedor", "produccion"];
const DEPTOS = ["ventas", "analisis", "estetica", "desarrollo"];
const SUBROLES = ["camarografo", "editor", "community_manager", "fullstack", "ia_ml", "qa"];

export default function GestionRoles({
  perfiles,
  currentUserId,
  departamentosExtra,
}: {
  perfiles: Perfil[];
  currentUserId: string;
  departamentosExtra: Record<string, string[]>;
}) {
  // Una baja deja `dado_de_baja_at`: ya no cuenta como solicitud pendiente.
  const pendientes = perfiles.filter((p) => !p.activo && !p.dado_de_baja_at);
  const activos = perfiles.filter((p) => p.activo);
  const bajas = perfiles.filter((p) => !p.activo && p.dado_de_baja_at);

  return (
    <>
      {pendientes.length > 0 && (
        <section className="card p-5 border-signal-warn/40">
          <h2 className="font-display font-semibold mb-1 flex items-center gap-2">
            Solicitudes pendientes
            <span className="text-xs bg-signal-warn/20 text-signal-warn px-2 py-0.5 rounded-full">{pendientes.length}</span>
          </h2>
          <p className="text-sm text-gray-500 mb-4">Asígnales un rol y depto real y apruébalas, o recházalas si no corresponden.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="text-left text-gray-500 border-b border-base-600">
                  <th className="py-2 pr-4">Usuario</th>
                  <th className="py-2 pr-4">Nota de solicitud</th>
                  <th className="py-2 pr-4">Rol</th>
                  <th className="py-2 pr-4">Depto principal</th>
                  <th className="py-2 pr-4">Deptos adicionales</th>
                  <th className="py-2 pr-4">Subrol</th>
                  <th className="py-2 pr-4">Acceso</th>
                  <th className="py-2 pr-4"></th>
                </tr>
              </thead>
              <tbody>
                {pendientes.map((p) => (
                  <FilaPerfil key={p.id} perfil={p} currentUserId={currentUserId} deptosExtraIniciales={departamentosExtra[p.id] || []} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card p-5">
        <h2 className="font-display text-xl font-semibold mb-1">Roles y permisos (RBAC)</h2>
        <p className="text-sm text-gray-500 mb-4">
          Los roles viven en la base de datos — cámbialos aquí sin tocar código. Una persona puede tener un depto
          principal y además pertenecer a otros deptos (columna &quot;Deptos adicionales&quot;) si atiende a más de uno.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-gray-500 border-b border-base-600">
                <th className="py-2 pr-4">Usuario</th>
                <th className="py-2 pr-4">Rol</th>
                <th className="py-2 pr-4">Depto principal</th>
                <th className="py-2 pr-4">Deptos adicionales</th>
                <th className="py-2 pr-4">Subrol</th>
                <th className="py-2 pr-4">Activo</th>
                <th className="py-2 pr-4"></th>
              </tr>
            </thead>
            <tbody>
              {activos.map((p) => (
                <FilaPerfil key={p.id} perfil={p} currentUserId={currentUserId} deptosExtraIniciales={departamentosExtra[p.id] || []} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {bajas.length > 0 && <ArchivoBajas bajas={bajas} />}
    </>
  );
}

// Las bajas no estorban en la pantalla: quedan cerradas aquí por si hay que
// devolverle el acceso a alguien.
function ArchivoBajas({ bajas }: { bajas: Perfil[] }) {
  return (
    <details className="card p-4">
      <summary className="cursor-pointer text-sm text-gray-500 hover:text-gray-300">Bajas ({bajas.length})</summary>
      <ul className="mt-3 divide-y divide-base-700">
        {bajas.map((p) => (
          <FilaBaja key={p.id} perfil={p} />
        ))}
      </ul>
    </details>
  );
}

function FilaBaja({ perfil }: { perfil: Perfil }) {
  const [trabajando, setTrabajando] = useState(false);
  const [listo, setListo] = useState(false);

  async function reactivar() {
    if (!window.confirm(`¿Devolverle el acceso a "${perfil.nombre_completo}"?`)) return;
    setTrabajando(true);
    const { error } = await reactivarUsuario(perfil.id);
    if (error) {
      alert(error);
      setTrabajando(false);
      return;
    }
    setListo(true);
  }

  if (listo) return null;
  return (
    <li className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="text-gray-400">{perfil.nombre_completo}</span>
      <button onClick={reactivar} disabled={trabajando} className="text-accent-soft text-xs hover:underline">
        {trabajando ? "Reactivando..." : "Reactivar"}
      </button>
    </li>
  );
}

function FilaPerfil({
  perfil,
  currentUserId,
  deptosExtraIniciales,
}: {
  perfil: Perfil;
  currentUserId: string;
  deptosExtraIniciales: string[];
}) {
  const [role, setRole] = useState(perfil.role);
  const [depto, setDepto] = useState(perfil.depto || "");
  const [subrol, setSubrol] = useState(perfil.subrol || "");
  const [aprobado, setAprobado] = useState(false);
  const [aprobando, setAprobando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [eliminado, setEliminado] = useState(false);
  const [deptosExtra, setDeptosExtra] = useState<string[]>(deptosExtraIniciales);
  const [guardandoDeptos, setGuardandoDeptos] = useState(false);
  const esUnoMismo = perfil.id === currentUserId;

  async function guardar(nuevoRole: string, nuevoDepto: string, nuevoSubrol: string) {
    setRole(nuevoRole as any);
    setDepto(nuevoDepto);
    setSubrol(nuevoSubrol);
    await actualizarRol(perfil.id, nuevoRole, nuevoDepto || null, nuevoSubrol || null);
  }

  async function alternarDeptoExtra(d: string) {
    const nuevos = deptosExtra.includes(d) ? deptosExtra.filter((x) => x !== d) : [...deptosExtra, d];
    setDeptosExtra(nuevos);
    setGuardandoDeptos(true);
    try {
      await actualizarDepartamentosExtra(perfil.id, nuevos);
    } finally {
      setGuardandoDeptos(false);
    }
  }

  async function aprobar() {
    setAprobando(true);
    try {
      await alternarActivo(perfil.id, true);
      setAprobado(true);
    } finally {
      setAprobando(false);
    }
  }

  async function eliminar() {
    const mensaje = perfil.activo
      ? `¿Dar de baja a "${perfil.nombre_completo}"? Perderá el acceso y dejará de aparecer aquí. Se conserva su historial.`
      : `¿Rechazar la solicitud de "${perfil.nombre_completo}"? Dejará de aparecer aquí y no podrá entrar.`;
    if (!window.confirm(mensaje)) return;

    setEliminando(true);
    const { error } = await eliminarUsuario(perfil.id);
    if (error) {
      alert(error);
      setEliminando(false);
      return;
    }
    setEliminado(true);
  }

  if (eliminado) return null;

  return (
    <tr className="border-b border-base-700">
      <td className="py-2 pr-4">{perfil.nombre_completo}</td>
      {!perfil.activo && <td className="py-2 pr-4 text-xs text-gray-500 max-w-[180px] truncate">{perfil.nota_solicitud || "—"}</td>}
      <td className="py-2 pr-4">
        <select id={`role-${perfil.id}`} name={`role-${perfil.id}`} value={role} onChange={(e) => guardar(e.target.value, depto, subrol)} className="input-field py-1">
          {ROLES.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </td>
      <td className="py-2 pr-4">
        <select id={`depto-${perfil.id}`} name={`depto-${perfil.id}`} value={depto} onChange={(e) => guardar(role, e.target.value, subrol)} className="input-field py-1">
          <option value="">—</option>
          {DEPTOS.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </td>
      <td className="py-2 pr-4">
        <div className="flex flex-wrap gap-2 max-w-[220px]">
          {DEPTOS.filter((d) => d !== depto).map((d) => (
            <label key={d} htmlFor={`depto-extra-${perfil.id}-${d}`} className="flex items-center gap-1 text-xs text-gray-400 whitespace-nowrap">
              <input
                id={`depto-extra-${perfil.id}-${d}`}
                name={`depto-extra-${perfil.id}-${d}`}
                type="checkbox"
                checked={deptosExtra.includes(d)}
                disabled={guardandoDeptos}
                onChange={() => alternarDeptoExtra(d)}
              />
              {d}
            </label>
          ))}
        </div>
      </td>
      <td className="py-2 pr-4">
        <select id={`subrol-${perfil.id}`} name={`subrol-${perfil.id}`} value={subrol} onChange={(e) => guardar(role, depto, e.target.value)} className="input-field py-1">
          <option value="">—</option>
          {SUBROLES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </td>
      <td className="py-2 pr-4">
        {perfil.activo ? (
          <span className="text-green-400 text-xs">● Activo</span>
        ) : (
          <button onClick={aprobar} disabled={aprobando || aprobado} className="btn-primary text-xs px-3 py-1.5 whitespace-nowrap">
            {aprobado ? "✓ Aprobado" : aprobando ? "Aprobando..." : "Aprobar acceso"}
          </button>
        )}
      </td>
      <td className="py-2 pr-4">
        {esUnoMismo ? (
          <span className="text-xs text-gray-600">Tu cuenta</span>
        ) : (
          <button onClick={eliminar} disabled={eliminando} className="text-signal-urgent text-xs whitespace-nowrap hover:underline">
            {eliminando ? "Dando de baja..." : perfil.activo ? "Dar de baja" : "Rechazar"}
          </button>
        )}
      </td>
    </tr>
  );
}