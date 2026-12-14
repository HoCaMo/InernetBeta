"use client";

import { useState, useTransition } from "react";
import { registrarPrepago, resolverProrroga, solicitarProrroga } from "./cobranza";

type Props =
  | { tipo: "pedir"; id: number }
  | { tipo: "aprobar" | "rechazar" | "prepago"; id: number };

const TEXTO = { pedir: "Pedir prórroga", aprobar: "Aprobar prórroga", rechazar: "Rechazar", prepago: "Registrar mes prepago" };

export default function BotonCobranza({ tipo, id }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function click() {
    let dias = 0;
    if (tipo === "pedir") {
      const r = prompt("¿Cuántos días? (1 a 7)", "7");
      if (r === null) return;
      dias = Number(r);
    } else if (!confirm(`¿${TEXTO[tipo]}?`)) return;

    iniciar(async () => {
      const res =
        tipo === "pedir" ? await solicitarProrroga(id, dias)
        : tipo === "prepago" ? await registrarPrepago(id)
        : await resolverProrroga(id, tipo === "aprobar" ? "ACEPTADA" : "RECHAZADA");
      setError(res.error);
    });
  }

  return (
    <div className="mt-1">
      <button type="button" disabled={pendiente} onClick={click}
        className="whitespace-nowrap rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-200 disabled:opacity-50">
        {TEXTO[tipo]}
      </button>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
