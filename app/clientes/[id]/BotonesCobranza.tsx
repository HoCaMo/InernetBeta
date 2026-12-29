"use client";

import { useState, useTransition } from "react";
import ModalConfirmar from "@/app/components/ModalConfirmar";
import {
  registrarPrepago,
  resolverProrroga,
  solicitarProrroga,
} from "./cobranza";

type Props =
  | { tipo: "pedir"; id: number }
  | { tipo: "aprobar" | "rechazar" | "prepago"; id: number };

const TEXTO = {
  pedir: "Pedir prórroga",
  aprobar: "Aprobar prórroga",
  rechazar: "Rechazar",
  prepago: "Registrar mes prepago",
};
const PREGUNTA = {
  pedir: "¿Cuántos días de prórroga necesitas? (de 1 a 7)",
  aprobar: "¿Aprobar esta prórroga?",
  rechazar: "¿Rechazar esta prórroga?",
  prepago: "¿Registrar el pago del mes de este plan prepago?",
};

export default function BotonCobranza({ tipo, id }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [dias, setDias] = useState("7");
  const [pendiente, iniciar] = useTransition();

  function aceptar() {
    const n = Number(dias);
    if (tipo === "pedir" && (!Number.isInteger(n) || n < 1 || n > 7)) {
      setError("Escribe un número de días entre 1 y 7");
      return;
    }
    iniciar(async () => {
      const res =
        tipo === "pedir"
          ? await solicitarProrroga(id, n)
          : tipo === "prepago"
            ? await registrarPrepago(id)
            : await resolverProrroga(
                id,
                tipo === "aprobar" ? "ACEPTADA" : "RECHAZADA",
              );
      setError(res.error);
      setAbierto(false);
    });
  }

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        className="whitespace-nowrap rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-200"
      >
        {TEXTO[tipo]}
      </button>
      {error && <p className="text-xs text-red-400">{error}</p>}

      <ModalConfirmar
        abierto={abierto}
        titulo={TEXTO[tipo]}
        mensaje={PREGUNTA[tipo]}
        detalle={
          tipo === "prepago" ? "Se avisará al resto del equipo." : undefined
        }
        cargando={pendiente}
        onAceptar={aceptar}
        onRechazar={() => setAbierto(false)}
      >
        {tipo === "pedir" && (
          <input
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={dias}
            onChange={(e) =>
              setDias(e.target.value.replace(/\D/g, "").slice(0, 1))
            }
            className="w-20 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-center text-white"
            aria-label="Días de prórroga"
          />
        )}
      </ModalConfirmar>
    </div>
  );
}
