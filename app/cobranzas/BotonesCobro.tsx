"use client";

import { useState, useTransition } from "react";
import ModalConfirmar from "@/app/components/ModalConfirmar";
import { pagarDeuda, pagarMes } from "./actions";

export default function BotonesCobro({
  idCliente,
  cantidad,
  actor,
}: {
  idCliente: number;
  cantidad: number;
  actor: string; // quien registrará el pago: "Nombre (ROL)"
}) {
  const [error, setError] = useState<string | null>(null);
  const [pregunta, setPregunta] = useState<null | "mes" | "deuda">(null);
  const [pendiente, iniciar] = useTransition();

  function aceptar() {
    const tipo = pregunta;
    if (!tipo) return;
    iniciar(async () => {
      const r = await (tipo === "mes"
        ? pagarMes(idCliente)
        : pagarDeuda(idCliente));
      setError(r.error);
      setPregunta(null);
    });
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setError(null);
            setPregunta("mes");
          }}
          className="rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-400"
        >
          $ Pagar Mes
        </button>
        <button
          type="button"
          disabled={cantidad < 2}
          onClick={() => {
            setError(null);
            setPregunta("deuda");
          }}
          className="rounded-md bg-amber-500 px-3 py-1.5 text-xs font-medium text-slate-950 hover:bg-amber-400 disabled:opacity-40"
        >
          Pagar Deuda
        </button>
      </div>
      {error && <p className="max-w-56 text-xs text-red-400">{error}</p>}

      <ModalConfirmar
        abierto={pregunta !== null}
        titulo={
          pregunta === "deuda"
            ? "Registrar pago de la deuda"
            : "Registrar pago del mes"
        }
        mensaje={
          pregunta === "deuda"
            ? `¿Registrar el pago de los ${cantidad} recibos pendientes de este cliente?`
            : "¿Registrar el pago del recibo más antiguo de este cliente?"
        }
        detalle={`Lo registrará: ${actor}. Se avisará al resto del equipo.`}
        cargando={pendiente}
        onAceptar={aceptar}
        onRechazar={() => setPregunta(null)}
      />
    </div>
  );
}
