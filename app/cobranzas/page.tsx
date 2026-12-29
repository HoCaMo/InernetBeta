import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import Shell from "@/app/components/Shell";
import { nombreMes } from "@/app/lib/facturacion";
import { consultarCobranzas, textoRetraso } from "@/app/lib/cobranzas";
import { colorEstado, limaAhora } from "@/app/lib/estados";
import BotonesCobro from "./BotonesCobro";
import GenerarPeriodo from "./GenerarPeriodo";

const fecha = (d: Date) =>
  d.toLocaleDateString("en-GB", { timeZone: "America/Lima" });
const soles = (n: number) => `S/. ${n.toFixed(2)}`;
const CAMPO =
  "w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none";

export default async function CobranzasPage({
  searchParams,
}: {
  searchParams: Promise<{ mora?: string; q?: string }>;
}) {
  const session = await auth();
  if (!session) redirect("/login");
  const { rol } = session.user;
  const puedeCobrar = rol === "JEFE" || rol === "ADMINISTRADOR";

  const sp = await searchParams;
  const mora = sp.mora ?? "";
  const q = (sp.q ?? "").trim();
  const { chips, filas, truncado } = await consultarCobranzas(session.user, {
    q,
    mora,
  });

  const chipsDef: { id: string; label: string; n: number; color: string }[] = [
    {
      id: "",
      label: "Con deuda",
      n: chips.conDeuda,
      color: "border-slate-500 text-slate-200",
    },
    {
      id: "0",
      label: "Al día",
      n: chips.alDia,
      color: "border-emerald-500/60 text-emerald-300",
    },
    {
      id: "1",
      label: "1 mes",
      n: chips.m1,
      color: "border-lime-500/60 text-lime-300",
    },
    {
      id: "2",
      label: "2 meses",
      n: chips.m2,
      color: "border-amber-500/60 text-amber-300",
    },
    {
      id: "3",
      label: "3+ meses",
      n: chips.m3,
      color: "border-red-500/60 text-red-300",
    },
    {
      id: "susp",
      label: "Suspendidos",
      n: chips.susp,
      color: "border-orange-500/60 text-orange-300",
    },
    {
      id: "baja",
      label: "Bajas",
      n: chips.bajas,
      color: "border-slate-500 text-slate-300",
    },
  ];
  const enlace = (id: string) =>
    `/cobranzas?${new URLSearchParams({ ...(id ? { mora: id } : {}), ...(q ? { q } : {}) })}`;
  const paramsExcel = new URLSearchParams({
    ...(mora ? { mora } : {}),
    ...(q ? { q } : {}),
  });

  // Periodos que se pueden generar a mano: mes actual y los 2 siguientes
  const l = limaAhora();
  const opciones = [0, 1, 2].map((i) => {
    const d = new Date(l.getFullYear(), l.getMonth() + i, 1);
    return {
      valor: `${d.getFullYear()}-${d.getMonth()}`,
      etiqueta: `${nombreMes(d.getMonth()).replace(/^./, (x) => x.toUpperCase())} ${d.getFullYear()}`,
    };
  });

  return (
    <Shell nombre={session.user.name ?? ""} rol={rol}>
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
        <div className="bg-emerald-500 px-4 py-2 text-sm font-semibold uppercase tracking-wide text-white">
          Pago mensualidad del cliente
        </div>

        {/* Etiquetas de morosidad */}
        <div className="flex flex-wrap gap-2 p-4 pb-2">
          {chipsDef.map((c) => (
            <Link
              key={c.id}
              href={enlace(c.id)}
              className={`rounded-md border px-3 py-1.5 text-sm transition ${c.color} ${
                mora === c.id
                  ? "bg-slate-800 font-semibold"
                  : "bg-transparent hover:bg-slate-800/60"
              }`}
            >
              {c.label}{" "}
              <span className="ml-1 rounded bg-slate-950/60 px-1.5 text-xs">
                {c.n}
              </span>
            </Link>
          ))}
        </div>

        <form className="grid gap-3 p-4 md:grid-cols-[1fr_auto_auto_auto] md:items-end">
          <input type="hidden" name="mora" value={mora} />
          <label className="grid gap-1 text-sm text-slate-300">
            Buscar por cliente
            <input
              name="q"
              defaultValue={q}
              placeholder="Nombre, apellido o documento"
              className={CAMPO}
            />
          </label>
          <button className="rounded-md bg-emerald-500 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-400">
            Buscar
          </button>
          <a
            href={`/cobranzas/excel?${paramsExcel}`}
            className="rounded-md border border-emerald-500 px-5 py-2 text-center text-sm font-medium text-emerald-400 hover:bg-emerald-500/10"
          >
            Descargar Excel
          </a>
          <Link
            href="/dashboard"
            className="rounded-md bg-red-600 px-5 py-2 text-center text-sm font-medium text-white hover:bg-red-500"
          >
            Salir
          </Link>
        </form>

        {puedeCobrar && (
          <div className="border-t border-slate-800 px-4 py-3">
            <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">
              Emisión manual de recibos
            </p>
            <GenerarPeriodo
              opciones={opciones}
              porDefecto={opciones[1].valor}
            />
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-800 text-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Clientes</th>
                <th className="px-3 py-3 font-semibold">F. Vence</th>
                <th className="px-3 py-3 font-semibold">Retraso</th>
                <th className="px-3 py-3 font-semibold">Adeuda</th>
                <th className="px-3 py-3 font-semibold">Estado</th>
                <th className="px-3 py-3 font-semibold">Cobrador</th>
                {puedeCobrar && (
                  <th className="px-3 py-3 text-center font-semibold">
                    Acciones
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const retraso = textoRetraso(f);
                return (
                  <tr
                    key={f.idCliente}
                    className="border-t border-slate-800 align-middle"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/clientes/${f.idCliente}`}
                        className="text-xs font-medium uppercase text-slate-100 hover:text-amber-400"
                      >
                        {f.nombre}
                      </Link>
                      <p className="font-mono text-[11px] text-slate-500">
                        {f.contratos.join(" · ")}
                      </p>
                      <p className="text-xs text-emerald-400">
                        {f.concepto || f.planes}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {f.fechaVence ? (
                        <>
                          <p className="text-slate-200">
                            {fecha(f.fechaVence)}
                          </p>
                          {f.prorrogado && (
                            <p className="text-red-400">
                              Prórroga hasta: {fecha(f.fechaVence)}
                            </p>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td
                      className={`px-3 py-3 text-xs font-medium ${retraso ? "text-red-400" : "text-emerald-400"}`}
                    >
                      {retraso ?? "Al día"}
                    </td>
                    <td className="px-3 py-3 text-xs font-semibold text-red-300">
                      {f.adeuda > 0 ? soles(f.adeuda) : "—"}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] ${colorEstado[f.estado]}`}
                      >
                        {f.estado}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-300">
                      {f.cobrador || (
                        <span className="text-slate-500">Sin asignar</span>
                      )}
                    </td>
                    {puedeCobrar && (
                      <td className="px-3 py-3">
                        {f.pendientes > 0 || f.estado === "SUSPENDIDO" ? (
                          <BotonesCobro
                            idCliente={f.idCliente}
                            cantidad={f.pendientes}
                            actor={`${session.user.name ?? ""} (${rol})`}
                          />
                        ) : (
                          <span className="block text-center text-xs text-slate-500">
                            —
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {filas.length === 0 && (
                <tr>
                  <td
                    colSpan={puedeCobrar ? 7 : 6}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    Sin clientes en esta categoría
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-800 px-4 py-2 text-xs text-slate-500">
          {filas.length} cliente(s)
          {truncado ? " · lista limitada a los primeros 2000 clientes" : ""}
        </p>
      </div>
    </Shell>
  );
}
