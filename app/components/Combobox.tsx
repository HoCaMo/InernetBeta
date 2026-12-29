"use client";

import { useState, useRef, useEffect } from "react";

// Lista desplegable con búsqueda. Se elige con el mouse o con el teclado
// (flechas, Enter y Escape). Solo acepta valores de la lista.
export default function Combobox({
  name,
  value,
  onChange,
  options,
  placeholder,
  disabled,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  disabled?: boolean;
}) {
  const [texto, setTexto] = useState(value);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);

  useEffect(() => {
    setTexto(value);
  }, [value]);

  useEffect(() => {
    function handleClickFuera(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setAbierto(false);
        setTexto(value); // si no seleccionó nada de la lista, vuelve al último valor válido
      }
    }
    document.addEventListener("mousedown", handleClickFuera);
    return () => document.removeEventListener("mousedown", handleClickFuera);
  }, [value]);

  // Con una opción ya elegida se muestra la lista completa; al escribir, solo las que coinciden
  const filtro = texto === value ? "" : texto.toLowerCase();
  const filtradas = options
    .filter((o) => o.toLowerCase().includes(filtro))
    .slice(0, 50);

  useEffect(() => {
    lista.current
      ?.querySelector<HTMLElement>('[data-activo="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [activo, abierto]);

  function elegir(o: string) {
    onChange(o);
    setTexto(o);
    setAbierto(false);
  }

  function teclado(e: React.KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAbierto(true);
      setActivo((i) => Math.min(i + 1, filtradas.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActivo((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      if (abierto) {
        e.preventDefault(); // no enviar el formulario al elegir
        if (filtradas[activo]) elegir(filtradas[activo]);
      }
    } else if (e.key === "Escape") {
      setAbierto(false);
      setTexto(value);
    } else if (e.key === "Tab") {
      setAbierto(false);
    }
  }

  return (
    <div className="relative" ref={ref}>
      {/* Este input oculto es el que realmente viaja en el formulario */}
      <input type="hidden" name={name} value={value} />

      <input
        type="text"
        role="combobox"
        aria-expanded={abierto}
        aria-autocomplete="list"
        disabled={disabled}
        value={texto}
        placeholder={disabled ? "—" : (placeholder ?? "Escribe para buscar...")}
        onFocus={() => {
          setActivo(0);
          setAbierto(true);
        }}
        onChange={(e) => {
          setTexto(e.target.value);
          setActivo(0);
          setAbierto(true);
          if (e.target.value === "") onChange("");
        }}
        onKeyDown={teclado}
        autoComplete="off"
        className="w-full rounded-md border border-slate-700 bg-slate-950/60 py-2 pl-3 pr-9 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-50"
      />
      <svg
        viewBox="0 0 24 24"
        className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition ${abierto ? "rotate-180" : ""}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="6 9 12 15 18 9" />
      </svg>

      {abierto && !disabled && (
        <div className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-slate-700 bg-slate-900 shadow-xl">
          {filtradas.length === 0 ? (
            <p className="px-3 py-2 text-sm text-slate-500">Sin resultados</p>
          ) : (
            <ul ref={lista} role="listbox">
              {filtradas.map((o, i) => (
                <li
                  key={o}
                  role="option"
                  aria-selected={o === value}
                  data-activo={i === activo}
                >
                  <button
                    type="button"
                    onMouseEnter={() => setActivo(i)}
                    onClick={() => elegir(o)}
                    className={`block w-full px-3 py-2 text-left text-sm ${
                      i === activo
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "text-slate-200"
                    } ${o === value ? "font-semibold" : ""}`}
                  >
                    {o}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
