import Link from "next/link";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import Shell from "@/app/components/Shell";

const POR_PAGINA = 30;
const ESTADOS = ["PENDIENTE", "EMITIDA", "SIMULADA", "ERROR"];

export default async function BoletasPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; estado?: string; page?: string }>;
}) {
  const session = await auth();
  if (!session) redirect("/login");
  const { rol, idUsuario } = session.user;

  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const estado = ESTADOS.includes(sp.estado ?? "") ? sp.estado! : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const acceso: Prisma.BoletaWhereInput =
    rol === "JEFE"
      ? {}
      : rol === "ADMINISTRADOR"
        ? { pago: { cliente: { asignadoA: { idSupervisor: idUsuario } } } }
        : { pago: { cliente: { idAsignadoA: idUsuario } } };

  const busqueda: Prisma.BoletaWhereInput = q
    ? {
        OR: [
          {
            pago: { cliente: { nombre: { contains: q, mode: "insensitive" } } },
          },
          {
            pago: {
              cliente: { apellido: { contains: q, mode: "insensitive" } },
            },
          },
          {
            pago: {
              cliente: {
                documentos: { some: { numeroDocumento: { contains: q } } },
              },
            },
          },
          { pago: { periodo: { contains: q } } },
          { numeroSunat: { contains: q } },
          ...(/^\d+$/.test(q) && q.length < 9 ? [{ idBoleta: Number(q) }] : []),
        ],
      }
    : {};

  const where: Prisma.BoletaWhereInput = {
    AND: [acceso, busqueda, estado ? { estadoSunat: estado } : {}],
  };

  const [total, boletas] = await Promise.all([
    prisma.boleta.count({ where }),
    prisma.boleta.findMany({
      where,
      orderBy: { fechaEmision: "desc" },
      skip: (page - 1) * POR_PAGINA,
      take: POR_PAGINA,
      include: {
        pago: { include: { cliente: { include: { documentos: true } } } },
      },
    }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlace = (p: number) =>
    `/boletas?${new URLSearchParams({ ...(q ? { q } : {}), ...(estado ? { estado } : {}), page: String(p) })}`;

  return (
    <Shell nombre={session.user.name ?? ""} rol={session.user.rol}>
      <h1 className="text-xl font-semibold">Boletas</h1>

      <form className="mt-4 flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Cliente, documento, número o periodo (2026-12)"
          className="min-w-64 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
        />
        <select
          name="estado"
          defaultValue={estado}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
        >
          <option value="">Todos los estados</option>
          {ESTADOS.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
        <button className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-slate-950">
          Buscar
        </button>
      </form>

      <p className="mt-3 text-xs text-slate-400">{total} boleta(s)</p>

      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-400">
            <tr>
              <th className="px-3 py-2.5">N.°</th>
              <th className="px-3 py-2.5">Fecha</th>
              <th className="px-3 py-2.5">Cliente</th>
              <th className="px-3 py-2.5">Documento</th>
              <th className="px-3 py-2.5">Periodo</th>
              <th className="px-3 py-2.5 text-right">Total</th>
              <th className="px-3 py-2.5">Estado</th>
              <th className="px-3 py-2.5"></th>
            </tr>
          </thead>
          <tbody>
            {boletas.map((b) => {
              const c = b.pago.cliente;
              const d = c.documentos[0];
              return (
                <tr key={b.idBoleta} className="border-t border-slate-800">
                  <td className="px-3 py-2.5 font-mono">
                    {b.numeroSunat
                      ? `${b.serieSunat}-${b.numeroSunat}`
                      : `${b.serie}-${String(b.idBoleta).padStart(8, "0")}`}
                  </td>
                  <td className="px-3 py-2.5">
                    {b.fechaEmision.toLocaleDateString("es-PE", {
                      timeZone: "America/Lima",
                    })}
                  </td>
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/clientes/${c.idCliente}`}
                      className="hover:text-amber-400"
                    >
                      {c.nombre} {c.apellido ?? ""}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">
                    {d ? `${d.tipoDocumento} ${d.numeroDocumento}` : "—"}
                  </td>
                  <td className="px-3 py-2.5">{b.pago.periodo}</td>
                  <td className="px-3 py-2.5 text-right">
                    S/ {Number(b.total).toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5">{b.estadoSunat}</td>
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/boletas/${b.idPago}`}
                      className="text-amber-500 hover:text-amber-400"
                    >
                      Ver
                    </Link>
                    {" · "}
                    <a
                      href={`/boletas/${b.idPago}/pdf`}
                      download
                      className="text-amber-500 hover:text-amber-400"
                    >
                      PDF
                    </a>
                  </td>
                </tr>
              );
            })}
            {boletas.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="px-3 py-6 text-center text-slate-400"
                >
                  Sin resultados
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {paginas > 1 && (
        <div className="mt-4 flex items-center gap-3 text-sm">
          {page > 1 && (
            <Link href={enlace(page - 1)} className="text-amber-500">
              ← Anterior
            </Link>
          )}
          <span className="text-slate-400">
            Página {page} de {paginas}
          </span>
          {page < paginas && (
            <Link href={enlace(page + 1)} className="text-amber-500">
              Siguiente →
            </Link>
          )}
        </div>
      )}
    </Shell>
  );
}
