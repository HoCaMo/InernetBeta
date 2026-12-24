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
  const [confirmando, setConfirmando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function borrar() {
    iniciar(async () => {
      const r = await borrarNotificacionesAntiguas();
      setError(r.error);
      setResultado(r.ok ? `Se borraron ${r.borradas} notificación(es).` : null);
      setConfirmando(false);
    });
  }

  return (
    <div className="mb-4">
      {!confirmando ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-400">
            {antiguas > 0
              ? `Tienes ${antiguas} notificación(es) de meses anteriores.`
              : "No hay notificaciones de meses anteriores."}
          </p>
          <button
            type="button"
            disabled={pendiente || antiguas === 0}
            onClick={() => {
              setResultado(null);
              setError(null);
              setConfirmando(true);
            }}
            className="rounded-lg border border-amber-500 px-4 py-1.5 text-sm text-amber-400 transition hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Borrar notificaciones anteriores
          </button>
        </div>
      ) : (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-4">
          <p className="text-sm font-medium text-amber-300">
            Se van a borrar {antiguas} notificación(es).
          </p>
          <p className="mt-1 text-sm text-slate-300">
            Las {delMes} de {mes} (mes presente) se conservan. Esta acción no se
            puede deshacer.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={pendiente}
              onClick={borrar}
              className="rounded-md bg-amber-500 px-4 py-1.5 text-sm font-medium text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {pendiente ? "Borrando…" : "Sí, borrar"}
            </button>
            <button
              type="button"
              disabled={pendiente}
              onClick={() => setConfirmando(false)}
              className="rounded-md border border-slate-600 px-4 py-1.5 text-sm text-slate-200 hover:bg-slate-800"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
      {resultado && (
        <p className="mt-2 text-sm text-emerald-400">{resultado}</p>
      )}
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </div>
  );
}
