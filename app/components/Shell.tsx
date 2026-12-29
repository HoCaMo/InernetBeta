"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import NotificationBell from "./NotificationBell";
import LogoutButton from "./LogoutButton";

type Rol = "JEFE" | "ADMINISTRADOR" | "TRABAJADOR";
type Hijo = { href: string; label: string };
type Grupo = {
  label: string;
  icono: keyof typeof ICONOS;
  href: string; // destino al hacer clic en el menú lateral
  match: string[]; // rutas que pertenecen a esta pestaña
  exacto?: boolean;
  hijos?: Hijo[]; // subpestañas (barra superior)
};

// Iconos simples (estilo Feather)
const ICONOS = {
  panel: (
    <>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
    </>
  ),
  solicitudes: (
    <>
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
      <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </>
  ),
  clientes: (
    <>
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  cobranzas: (
    <>
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </>
  ),
  planes: (
    <>
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </>
  ),
  perfil: (
    <>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
};

const PERFIL: Grupo = {
  label: "Perfil",
  icono: "perfil",
  href: "/perfil",
  match: ["/perfil"],
  hijos: [
    { href: "/perfil?tab=password", label: "Contraseña" },
    { href: "/perfil?tab=notificaciones", label: "Notificaciones" },
  ],
};
const SOLICITUDES: Grupo = {
  label: "Solicitudes",
  icono: "solicitudes",
  href: "/solicitudes",
  match: ["/solicitudes"],
};
const COBRANZAS: Grupo = {
  label: "Cobranzas",
  icono: "cobranzas",
  href: "/cobranzas",
  match: ["/cobranzas", "/boletas", "/finanzas"],
  hijos: [
    { href: "/cobranzas", label: "Pagos" },
    { href: "/boletas", label: "Boletas" },
    { href: "/finanzas", label: "Finanzas" },
  ],
};
const CLIENTES: Grupo = {
  label: "Clientes",
  icono: "clientes",
  href: "/clientes/gestion",
  match: ["/clientes", "/ubigeo"],
  hijos: [
    { href: "/clientes/gestion", label: "Gestión" },
    { href: "/ubigeo/mapa", label: "Mapa" },
  ],
};

const NAV_POR_ROL: Record<Rol, Grupo[]> = {
  JEFE: [
    {
      label: "Panel",
      icono: "panel",
      href: "/jefe",
      match: ["/jefe"],
      exacto: true,
    },
    SOLICITUDES,
    CLIENTES,
    COBRANZAS,
    {
      label: "Planes",
      icono: "planes",
      href: "/jefe/planes",
      match: ["/jefe/planes"],
    },
    PERFIL,
  ],
  ADMINISTRADOR: [
    {
      label: "Panel",
      icono: "panel",
      href: "/administrador",
      match: ["/administrador"],
      exacto: true,
    },
    SOLICITUDES,
    CLIENTES,
    COBRANZAS,
    PERFIL,
  ],
  TRABAJADOR: [
    {
      label: "Panel",
      icono: "panel",
      href: "/trabajador",
      match: ["/trabajador"],
      exacto: true,
    },
    {
      label: "Clientes",
      icono: "clientes",
      href: "/clientes/nuevo",
      match: ["/clientes", "/ubigeo"],
      hijos: [
        { href: "/clientes/nuevo", label: "Nuevo cliente" },
        { href: "/ubigeo/mapa", label: "Mapa" },
      ],
    },
    {
      label: "Boletas",
      icono: "cobranzas",
      href: "/boletas",
      match: ["/boletas"],
    },
    SOLICITUDES,
    PERFIL,
  ],
};

function activo(g: Grupo, pathname: string) {
  return g.exacto
    ? pathname === g.href
    : g.match.some((m) => pathname === m || pathname.startsWith(m + "/"));
}

function Icono({ nombre }: { nombre: keyof typeof ICONOS }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONOS[nombre]}
    </svg>
  );
}

// Subpestañas en la parte superior de cada pestaña
function Subpestanas({ grupo }: { grupo: Grupo }) {
  const pathname = usePathname();
  const tabActual = useSearchParams().get("tab") ?? "password";
  if (!grupo.hijos) return null;

  return (
    <nav className="flex flex-wrap gap-1 border-b border-slate-800 bg-slate-900/40 px-6">
      {grupo.hijos.map((h) => {
        const [ruta, query] = h.href.split("?");
        const tab = query ? new URLSearchParams(query).get("tab") : null;
        const esActivo = pathname === ruta && (!tab || tab === tabActual);
        return (
          <Link
            key={h.href}
            href={h.href}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm transition ${
              esActivo
                ? "border-amber-500 font-medium text-amber-400"
                : "border-transparent text-slate-400 hover:text-white"
            }`}
          >
            {h.label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function Shell({
  nombre,
  rol,
  children,
}: {
  nombre: string;
  rol: Rol;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  const nav = NAV_POR_ROL[rol] ?? [];
  const grupoActual = nav.find((g) => activo(g, pathname));

  return (
    <div className="flex min-h-screen bg-slate-950">
      {abierto && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setAbierto(false)}
        />
      )}

      {/* Menú lateral */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-slate-800 bg-slate-900 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          abierto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col items-center border-b border-slate-800 px-4 py-6">
          <Link href="/" onClick={() => setAbierto(false)}>
            <Image
              src="/logo-rt.png"
              alt="Red Trujillo"
              width={72}
              height={78}
              priority
            />
          </Link>
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.25em] text-amber-500">
            Red Trujillo
          </p>
          <p className="mt-1 text-center text-sm text-slate-200">{nombre}</p>
          <p className="text-xs text-slate-500">{rol}</p>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {nav.map((g) => {
            const esActivo = g === grupoActual;
            return (
              <Link
                key={g.label}
                href={g.href}
                onClick={() => setAbierto(false)}
                className={`flex items-center gap-3 rounded-lg border-l-2 px-3 py-2.5 text-sm transition ${
                  esActivo
                    ? "border-amber-500 bg-slate-800 font-medium text-amber-400"
                    : "border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-white"
                }`}
              >
                <Icono nombre={g.icono} />
                {g.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior */}
        <header className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/60 px-6 py-3 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Abrir menú"
              onClick={() => setAbierto(true)}
              className="rounded-lg border border-slate-700 p-2 text-slate-300 lg:hidden"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <LogoutButton />
          </div>
        </header>

        {/* Subpestañas */}
        {grupoActual?.hijos && (
          <Suspense fallback={null}>
            <Subpestanas grupo={grupoActual} />
          </Suspense>
        )}

        <main className="mx-auto w-full max-w-6xl px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
