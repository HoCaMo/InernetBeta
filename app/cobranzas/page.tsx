import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import Shell from "@/app/components/Shell";
import { nombreMes } from "@/app/lib/facturacion";
import BotonesCobro from "./BotonesCobro";

const fecha = (d: Date) =>
  d.toLocaleDateString("en-GB", { timeZone: "America/Lima" });
const soles = (n: number) => `S/. ${n.toFixed(2)}`;
const CAMPO =
  "w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none";

export default async function CobranzasPage({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string; mes?: string; q?: string }>;
}) {
  const session = await auth();
  if (!session) redirect("/login");
  const { rol, idUsuario } = session.user;

  const sp = await searchParams;
  const anioActual = new Date().getFullYear();
  const anio = Number(sp.anio) || anioActual;
  const mes = Number(sp.mes) >= 1 && Number(sp.mes) <= 12 ? Number(sp.mes) : 0;
  const q = (sp.q ?? "").trim();
  const puedeCobrar = rol === "JEFE" || rol === "ADMINISTRADOR";

  const acceso: Prisma.ClienteWhereInput =
    rol === "JEFE"
      ? {}
      : rol === "ADMINISTRADOR"
        ? { asignadoA: { idSupervisor: idUsuario } }
        : { idAsignadoA: idUsuario };
  const busqueda: Prisma.ClienteWhereInput = q
    ? {
        OR: [
          { nombre: { contains: q, mode: "insensitive" } },
          { apellido: { contains: q, mode: "insensitive" } },
          { documentos: { some: { numeroDocumento: { contains: q } } } },
        ],
      }
    : {};

  const pagos = await prisma.pago.findMany({
    where: {
      estado: { not: "PAGADO" },
      periodo: mes
        ? `${anio}-${String(mes).padStart(2, "0")}`
        : { startsWith: String(anio) },
      cliente: { AND: [acceso, busqueda, { estadoAprobacion: "ACEPTADO" }] },
    },
    orderBy: { fechaVencimiento: "asc" },
    take: 1000,
    include: { cliente: true },
  });

  // Agrupa por cliente: el recibo más antiguo manda la fecha y el retraso
  const filas = new Map<number, { nombre: string; pagos: typeof pagos }>();
  for (const p of pagos) {
    const f = filas.get(p.idCliente) ?? {
      nombre: `${p.cliente.nombre} ${p.cliente.apellido ?? ""}`.trim(),
      pagos: [],
    };
    f.pagos.push(p);
    filas.set(p.idCliente, f);
  }
  const lista = [...filas.entries()].slice(0, 200);
  const ahora = Date.now();

  return (
    <Shell nombre={session.user.name ?? ""} rol={rol}>
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
        <div className="bg-emerald-500 px-4 py-2 text-sm font-semibold uppercase tracking-wide text-white">
          Pago mensualidad del cliente
        </div>

        <form className="grid gap-3 p-4 md:grid-cols-[120px_180px_1fr_auto_auto] md:items-end">
          <label className="grid gap-1 text-sm text-slate-300">
            Seleccione año
            <select name="anio" defaultValue={anio} className={CAMPO}>
              {[anioActual - 1, anioActual, anioActual + 1].map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm text-slate-300">
            Seleccione mes
            <select name="mes" defaultValue={mes || ""} className={CAMPO}>
              <option value="">Todos los meses</option>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {nombreMes(i).replace(/^./, (x) => x.toUpperCase())}
                </option>
              ))}
            </select>
          </label>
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
          <Link
            href="/dashboard"
            className="rounded-md bg-red-600 px-5 py-2 text-center text-sm font-medium text-white hover:bg-red-500"
          >
            Salir
          </Link>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-800 text-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Clientes</th>
                <th className="px-3 py-3 font-semibold">F. Vence</th>
                <th className="px-3 py-3 font-semibold">Retraso</th>
                <th className="px-3 py-3 font-semibold">Adeuda</th>
                {puedeCobrar && (
                  <th className="px-3 py-3 text-center font-semibold">
                    Acciones
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {lista.map(([idCliente, f]) => {
                const primero = f.pagos[0];
                const dias = Math.floor(
                  (ahora - primero.fechaVencimiento.getTime()) / 86_400_000,
                );
                const retraso =
                  dias <= 0
                    ? null
                    : dias < 30
                      ? `${dias} días`
                      : `${Math.floor(dias / 30)} ${Math.floor(dias / 30) === 1 ? "mes" : "meses"}`;
                const adeuda = f.pagos.reduce(
                  (s, p) => s + Number(p.montoFinal),
                  0,
                );
                return (
                  <tr
                    key={idCliente}
                    className="border-t border-slate-800 align-middle"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/clientes/${idCliente}`}
                        className="text-xs font-medium uppercase text-slate-100 hover:text-amber-400"
                      >
                        {f.nombre}
                      </Link>
                      <p className="text-xs text-emerald-400">
                        {primero.concepto}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <p className="text-slate-200">
                        {fecha(primero.fechaVencimiento)}
                      </p>
                      {primero.prorrogado && (
                        <p className="text-red-400">
                          Prórroga hasta: {fecha(primero.fechaVencimiento)}
                        </p>
                      )}
                    </td>
                    <td
                      className={`px-3 py-3 text-xs font-medium ${retraso ? "text-red-400" : "text-emerald-400"}`}
                    >
                      {retraso ?? "Al día"}
                    </td>
                    <td className="px-3 py-3 text-xs font-semibold text-red-300">
                      {soles(adeuda)}
                    </td>
                    {puedeCobrar && (
                      <td className="px-3 py-3">
                        <BotonesCobro
                          idCliente={idCliente}
                          cantidad={f.pagos.length}
                        />
                      </td>
                    )}
                  </tr>
                );
              })}
              {lista.length === 0 && (
                <tr>
                  <td
                    colSpan={puedeCobrar ? 5 : 4}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    Sin recibos pendientes con esos filtros
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-800 px-4 py-2 text-xs text-slate-500">
          {lista.length} cliente(s) con deuda
        </p>
      </div>
    </Shell>
  );
}
