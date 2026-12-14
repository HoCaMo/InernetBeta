"use client";

import { useState, useTransition } from "react";
import { reintentarEmision } from "@/app/clientes/[id]/cobranza";

export default function Reintentar({ idBoleta }: { idBoleta: number }) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  return (
    <div className="mt-4 print:hidden">
      <button type="button" disabled={pendiente}
        onClick={() => iniciar(async () => setError((await reintentarEmision(idBoleta)).error))}
        className="rounded border px-4 py-2 text-sm disabled:opacity-50">
        {pendiente ? "Enviando…" : "Emitir / reintentar en SUNAT"}
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
