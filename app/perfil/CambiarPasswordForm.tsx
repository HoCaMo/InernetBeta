"use client";

import { useTransition, useState, useRef } from "react";
import { cambiarPassword } from "./actions";

const CAMPO =
  "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none";

export default function CambiarPasswordForm() {
  const [isPending, startTransition] = useTransition();
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function handleSubmit(formData: FormData) {
    setError(null);
    setMensaje(null);
    startTransition(async () => {
      try {
        // Acepta tanto acciones que lanzan error como las que devuelven { ok, error }
        const r = (await cambiarPassword(formData)) as unknown as
          | { ok?: boolean; error?: string }
          | undefined;
        if (r && r.ok === false)
          throw new Error(r.error ?? "Error al actualizar");
        setMensaje("Contraseña actualizada correctamente.");
        formRef.current?.reset();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al actualizar");
      }
    });
  }

  return (
    <form ref={formRef} action={handleSubmit} className="grid max-w-md gap-4">
      {mensaje && (
        <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">
          {mensaje}
        </p>
      )}
      {error && (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-400">
          {error}
        </p>
      )}

      <label className="grid gap-1 text-sm text-slate-300">
        Contraseña actual
        <input
          name="passwordActual"
          type="password"
          required
          autoComplete="current-password"
          className={CAMPO}
        />
      </label>
      <label className="grid gap-1 text-sm text-slate-300">
        Nueva contraseña
        <input
          name="passwordNueva"
          type="password"
          required
          autoComplete="new-password"
          className={CAMPO}
        />
      </label>
      <label className="grid gap-1 text-sm text-slate-300">
        Confirmar nueva contraseña
        <input
          name="confirmarPassword"
          type="password"
          required
          autoComplete="new-password"
          className={CAMPO}
        />
      </label>

      <button
        type="submit"
        disabled={isPending}
        className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
      >
        {isPending ? "Guardando..." : "Cambiar contraseña"}
      </button>
    </form>
  );
}
