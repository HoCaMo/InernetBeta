"use client";

import { useState, useTransition } from "react";
import { pagarDeuda, pagarMes } from "./actions";

export default function BotonesCobro({
  idCliente,
  cantidad,
}: {
  idCliente: number;
  cantidad: number;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function ejecutar(tipo: "mes" | "deuda") {
    const aviso =
      tipo === "mes"
        ? "¿Registrar el pago del recibo más antiguo?"
        : `¿Registrar el pago de los ${cantidad} recibos pendientes?`;
    if (!confirm(aviso)) return;
    iniciar(async () => {
      const r = await (tipo === "mes"
        ? pagarMes(idCliente)
        : pagarDeuda(idCliente));
      setError(r.error);
    });
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pendiente}
          onClick={() => ejecutar("mes")}
          className="rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-400 disabled:opacity-50"
        >
          $ Pagar Mes
        </button>
        <button
          type="button"
          disabled={pendiente || cantidad < 2}
          onClick={() => ejecutar("deuda")}
          className="rounded-md bg-amber-500 px-3 py-1.5 text-xs font-medium text-slate-950 hover:bg-amber-400 disabled:opacity-40"
        >
          Pagar Deuda
        </button>
      </div>
      {error && <p className="max-w-56 text-xs text-red-400">{error}</p>}
    </div>
  );
}
