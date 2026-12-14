"use client";

import { useState, useTransition } from "react";
import { marcarPagado } from "./actions";

export default function BotonPagar({ idPago }: { idPago: number }) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  return (
    <div>
      <button
        type="button"
        disabled={pendiente}
        onClick={() => {
          if (!confirm("¿Marcar este recibo como pagado?")) return;
          iniciar(async () => setError((await marcarPagado(idPago)).error));
        }}
        className="whitespace-nowrap rounded-lg bg-amber-500 px-3 py-1 text-xs font-medium text-slate-950 disabled:opacity-50"
      >
        {pendiente ? "Guardando…" : "Marcar pagado"}
      </button>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
