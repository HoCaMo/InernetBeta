"use client";

import { useState, useTransition } from "react";
import ModalConfirmar from "@/app/components/ModalConfirmar";
import { cambiarModalidad } from "./cobranza";

type Plan = { idPlan: number; nombre: string; precioMensual: number };

export default function CambioModalidad({
  idServicio,
  modalidad,
  planes,
}: {
  idServicio: number;
  modalidad: "POSTPAGO" | "PREPAGO";
  planes: Plan[];
}) {
  const [idPlan, setIdPlan] = useState<number | "">("");
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();

  function cambiar() {
    iniciar(async () => {
      const r = await cambiarModalidad(
        idServicio,
        modalidad === "POSTPAGO" ? "PREPAGO" : "POSTPAGO",
        idPlan === "" ? undefined : idPlan,
      );
      setError(r.error);
      setAbierto(false);
    });
  }

  const aviso =
    modalidad === "POSTPAGO"
      ? "¿Pasar este plan a PREPAGO?"
      : "¿Pasar a POSTPAGO con el plan elegido? El plan prepago actual se dará de baja y el mes impago se cobrará con el precio del plan nuevo.";

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {modalidad === "PREPAGO" && (
        <select
          value={idPlan}
          onChange={(e) =>
            setIdPlan(e.target.value ? Number(e.target.value) : "")
          }
          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
        >
          <option value="">Plan nuevo…</option>
          {planes.map((p) => (
            <option key={p.idPlan} value={p.idPlan}>
              {p.nombre} — S/ {p.precioMensual.toFixed(2)}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        disabled={pendiente || (modalidad === "PREPAGO" && idPlan === "")}
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        className="rounded-lg border border-amber-500 px-3 py-1 text-xs text-amber-400 disabled:opacity-40"
      >
        {modalidad === "POSTPAGO" ? "Pasar a PREPAGO" : "Pasar a POSTPAGO"}
      </button>
      {error && <p className="w-full text-xs text-red-400">{error}</p>}
      <ModalConfirmar
        abierto={abierto}
        titulo="Cambiar modalidad"
        mensaje={aviso}
        detalle="Se avisará al resto del equipo."
        cargando={pendiente}
        onAceptar={cambiar}
        onRechazar={() => setAbierto(false)}
      />
    </div>
  );
}
