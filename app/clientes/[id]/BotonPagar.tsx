"use client";

import { useState, useTransition } from "react";
import ModalConfirmar from "@/app/components/ModalConfirmar";
import { marcarPagado } from "./actions";

export default function BotonPagar({
  idPago,
  actor,
}: {
  idPago: number;
  actor?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();

  function aceptar() {
    iniciar(async () => {
      setError((await marcarPagado(idPago)).error);
      setAbierto(false);
    });
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        className="whitespace-nowrap rounded-lg bg-amber-500 px-3 py-1 text-xs font-medium text-slate-950"
      >
        Marcar pagado
      </button>
      {error && <p className="text-xs text-red-400">{error}</p>}

      <ModalConfirmar
        abierto={abierto}
        titulo="Registrar pago"
        mensaje="¿Marcar este recibo como pagado?"
        detalle={
          actor
            ? `Lo registrará: ${actor}. Se avisará al resto del equipo.`
            : "Se avisará al resto del equipo."
        }
        cargando={pendiente}
        onAceptar={aceptar}
        onRechazar={() => setAbierto(false)}
      />
    </div>
  );
}
