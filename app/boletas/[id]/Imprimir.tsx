"use client";

export default function Imprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="mt-6 rounded border px-4 py-2 text-sm print:hidden">
      Imprimir / Guardar PDF
    </button>
  );
}
