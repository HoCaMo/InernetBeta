"use client";

import { useState, useTransition } from "react";
import ModalConfirmar from "@/app/components/ModalConfirmar";
import { generarPeriodo } from "./actions";

type Opcion = { valor: string; etiqueta: string };

export default function GenerarPeriodo({
  opciones,
  porDefecto,
}: {
  opciones: Opcion[];
  porDefecto: string;
}) {
  const [valor, setValor] = useState(porDefecto);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();

  function generar() {
    const [anio, mes] = valor.split("-").map(Number);
    setMensaje(null);
    setError(null);
    iniciar(async () => {
      const r = await generarPeriodo(anio, mes);
      setError(r.error);
      setMensaje(r.mensaje);
      setAbierto(false);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        className="rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
      >
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.etiqueta}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => {
          setMensaje(null);
          setError(null);
          setAbierto(true);
        }}
        className="rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-amber-400 disabled:opacity-50"
      >
        Generar período
      </button>
      {mensaje && <span className="text-sm text-emerald-400">{mensaje}</span>}
      {error && <span className="text-sm text-red-400">{error}</span>}
      <ModalConfirmar
        abierto={abierto}
        titulo="Generar período"
        mensaje={`¿Emitir los recibos de ${opciones.find((o) => o.valor === valor)?.etiqueta ?? valor} para todos los planes postpago que aún no los tengan?`}
        cargando={pendiente}
        onAceptar={generar}
        onRechazar={() => setAbierto(false)}
      />
    </div>
  );
}
