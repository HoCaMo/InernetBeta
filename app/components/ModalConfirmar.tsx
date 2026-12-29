"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

// Cuadro de confirmación centrado. Bloquea la pantalla: no se cierra con clic afuera
// ni con Escape; solo con Aceptar o Rechazar.
export default function ModalConfirmar({
  abierto,
  titulo = "Confirmar acción",
  mensaje,
  detalle,
  cargando = false,
  textoAceptar = "Aceptar",
  textoRechazar = "Rechazar",
  onAceptar,
  onRechazar,
  children,
}: {
  abierto: boolean;
  titulo?: string;
  mensaje: string;
  detalle?: string;
  cargando?: boolean;
  textoAceptar?: string;
  textoRechazar?: string;
  onAceptar: () => void;
  onRechazar: () => void;
  children?: React.ReactNode;
}) {
  const montado = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!abierto) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, [abierto]);

  if (!abierto || !montado) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="modal-titulo"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 id="modal-titulo" className="text-lg font-semibold text-white">
          {titulo}
        </h2>
        <p className="mt-3 text-sm text-slate-200">{mensaje}</p>
        {detalle && <p className="mt-2 text-xs text-slate-400">{detalle}</p>}
        {children && <div className="mt-4">{children}</div>}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            disabled={cargando}
            onClick={onRechazar}
            className="rounded-md bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50"
          >
            {textoRechazar}
          </button>
          <button
            type="button"
            autoFocus
            disabled={cargando}
            onClick={onAceptar}
            className="rounded-md bg-emerald-500 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-400 disabled:opacity-60"
          >
            {cargando ? "Procesando…" : textoAceptar}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
