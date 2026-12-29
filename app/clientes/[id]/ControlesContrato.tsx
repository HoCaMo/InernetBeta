"use client";

import { useState, useTransition } from "react";
import ModalConfirmar from "@/app/components/ModalConfirmar";
import { asignarCobrador, darDeBaja } from "./cobranza";

type Opcion = { idUsuario: number; nombre: string };

export default function ControlesContrato({
  idServicio,
  idCobrador,
  cobradores,
}: {
  idServicio: number;
  idCobrador: number | null;
  cobradores: Opcion[];
}) {
  const [valor, setValor] = useState<number | "">(idCobrador ?? "");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();

  function cambiar(v: string) {
    const nuevo = v === "" ? "" : Number(v);
    setValor(nuevo);
    setError(null);
    setAviso(null);
    iniciar(async () => {
      const r = await asignarCobrador(idServicio, nuevo === "" ? null : nuevo);
      setError(r.error);
      if (r.ok) setAviso("Cobrador guardado");
    });
  }

  function baja() {
    iniciar(async () => {
      setError((await darDeBaja(idServicio)).error);
      setAbierto(false);
    });
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2 text-slate-300">
        Cobrador
        <select
          value={valor}
          disabled={pendiente}
          onChange={(e) => cambiar(e.target.value)}
          className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
        >
          <option value="">Sin cobrador asignado</option>
          {cobradores.map((c) => (
            <option key={c.idUsuario} value={c.idUsuario}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={pendiente}
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        className="rounded-md border border-red-500/60 px-3 py-1 text-xs text-red-400 hover:bg-red-500/10 disabled:opacity-50"
      >
        Dar de baja
      </button>
      {aviso && <span className="text-xs text-emerald-400">{aviso}</span>}
      {error && <span className="text-xs text-red-400">{error}</span>}
      <ModalConfirmar
        abierto={abierto}
        titulo="Dar de baja el contrato"
        mensaje="¿Dar de baja este contrato? Ya no generará recibos (las deudas pasadas se conservan)."
        detalle="Se avisará al resto del equipo."
        cargando={pendiente}
        onAceptar={baja}
        onRechazar={() => setAbierto(false)}
      />
    </div>
  );
}
