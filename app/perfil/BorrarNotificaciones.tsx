"use client";

import { useState, useTransition } from "react";
import { borrarNotificacionesAntiguas } from "./notificaciones";

export default function BorrarNotificaciones({
  antiguas,
  delMes,
  mes,
}: {
  antiguas: number;
  delMes: number;
  mes: string;
}) {
  const [resultado, setResultado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function borrar() {
    if (
      !confirm(
        `¿Borrar ${antiguas} notificación(es) de meses anteriores? No se puede deshacer.`,
      )
    )
      return;
    iniciar(async () => {
      const r = await borrarNotificacionesAntiguas();
      setError(r.error);
      setResultado(r.ok ? `Se borraron ${r.borradas} notificación(es).` : null);
    });
  }

  return (
    <div>
      <p className="text-sm text-slate-300">
        Se borrarán todas las notificaciones <strong>menos las de {mes}</strong>{" "}
        (mes presente).
      </p>
      <ul className="mt-3 space-y-1 text-sm">
        <li className="text-slate-200">
          A borrar:{" "}
          <span className="font-semibold text-amber-400">{antiguas}</span>
        </li>
        <li className="text-slate-200">
          Se conservan:{" "}
          <span className="font-semibold text-emerald-400">{delMes}</span>
        </li>
      </ul>
      <button
        type="button"
        disabled={pendiente || antiguas === 0}
        onClick={borrar}
        className="mt-5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-40"
      >
        {pendiente ? "Borrando…" : "Borrar notificaciones anteriores"}
      </button>
      {antiguas === 0 && !resultado && (
        <p className="mt-2 text-xs text-slate-500">
          No hay notificaciones de meses anteriores.
        </p>
      )}
      {resultado && (
        <p className="mt-3 text-sm text-emerald-400">{resultado}</p>
      )}
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
    </div>
  );
}
