import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Shell from "@/app/components/Shell";
import Link from "next/link";
import { listarClientes } from "@/app/lib/clientes";
import { codigoContrato, colorEstado, estadoDe } from "@/app/lib/estados";

const estadoBadge: Record<string, string> = {
  PENDIENTE: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  ACEPTADO: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  RECHAZADO: "bg-red-500/15 text-red-400 border-red-500/30",
};

export default async function GestionClientesPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.rol === "TRABAJADOR") redirect("/trabajador");

  const { estado } = await searchParams;
  const filtro =
    estado === "ACTIVO" || estado === "SUSPENDIDO" || estado === "BAJA"
      ? estado
      : "";
  const { clientes, conteos } = await listarClientes(session.user, filtro);

  const chips = [
    {
      id: "",
      label: "Todos",
      n: conteos.todos,
      color: "border-slate-500 text-slate-200",
    },
    {
      id: "ACTIVO",
      label: "Activos",
      n: conteos.ACTIVO,
      color: "border-emerald-500/60 text-emerald-300",
    },
    {
      id: "SUSPENDIDO",
      label: "Suspendidos",
      n: conteos.SUSPENDIDO,
      color: "border-amber-500/60 text-amber-300",
    },
    {
      id: "BAJA",
      label: "Bajas",
      n: conteos.BAJA,
      color: "border-red-500/60 text-red-300",
    },
  ];

  return (
    <Shell nombre={session.user.name ?? ""} rol={session.user.rol}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="mb-1 text-2xl font-semibold text-white">Clientes</h1>
          <p className="text-sm text-slate-400">
            Clic en un cliente para ver todos sus planes, pagos y solicitar
            cambios.
          </p>
        </div>
        <a
          href={`/clientes/gestion/excel${filtro ? `?estado=${filtro}` : ""}`}
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-400"
        >
          Descargar Excel
        </a>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-400">
          Total clientes {conteos.todos}
        </span>
        {chips.map((c) => (
          <Link
            key={c.id}
            href={
              c.id ? `/clientes/gestion?estado=${c.id}` : "/clientes/gestion"
            }
            className={`rounded-md border px-3 py-1.5 text-sm transition ${c.color} ${
              filtro === c.id
                ? "bg-slate-800 font-semibold"
                : "hover:bg-slate-800/60"
            }`}
          >
            {c.label}{" "}
            <span className="ml-1 rounded bg-slate-950/60 px-1.5 text-xs">
              {c.n}
            </span>
          </Link>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-900 text-slate-500">
            <tr className="text-left font-mono text-[11px] uppercase tracking-wider">
              <th className="px-4 py-2.5">Nombre</th>
              <th className="px-4 py-2.5">Teléfono</th>
              <th className="px-4 py-2.5">Creado por</th>
              <th className="px-4 py-2.5">Trabajador</th>
              <th className="px-4 py-2.5">Administrador</th>
              <th className="px-4 py-2.5">Contratos</th>
              <th className="px-4 py-2.5">Instalación</th>
              <th className="px-4 py-2.5">Derecho instal.</th>
              <th className="px-4 py-2.5">Estado</th>
              <th className="px-4 py-2.5">Activo</th>
            </tr>
          </thead>
          <tbody>
            {clientes.map((c) => {
              const primero = c.servicios[0];
              return (
                <tr
                  key={c.idCliente}
                  className="border-t border-slate-800 text-slate-200"
                >
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/clientes/${c.idCliente}`}
                      className="text-amber-400 hover:underline"
                    >
                      {c.nombre} {c.apellido ?? ""}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {c.telefonos[0]?.numero ?? "—"}
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {c.creadoPor?.nombre ?? "—"}
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {c.asignadoA?.nombre ?? "—"}
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {c.asignadoA?.supervisor?.nombre ?? "—"}
                  </td>
                  <td className="px-4 py-2.5">
                    {c.servicios.length === 0
                      ? "—"
                      : c.servicios.map((s) => (
                          <div
                            key={s.idServicio}
                            className="flex items-center gap-2 whitespace-nowrap"
                          >
                            <span className="font-mono text-xs text-slate-300">
                              {codigoContrato(s.idServicio)}
                            </span>
                            <span className="text-xs text-slate-400">
                              {s.planNombre ?? "—"}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] ${colorEstado[estadoDe(s)]}`}
                            >
                              {estadoDe(s)}
                            </span>
                          </div>
                        ))}
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {primero?.fechaHoraInstalacion
                      ? new Date(
                          primero.fechaHoraInstalacion,
                        ).toLocaleDateString("es-PE")
                      : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {primero?.tieneCostoInstalacion
                      ? `Sí (S/ ${Number(primero.derechoInstalacion).toFixed(2)})`
                      : "No"}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs ${estadoBadge[c.estadoAprobacion]}`}
                    >
                      {c.estadoAprobacion}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {c.activo === null ? "Sin definir" : c.activo ? "Sí" : "No"}
                  </td>
                </tr>
              );
            })}
            {clientes.length === 0 && (
              <tr>
                <td
                  colSpan={10}
                  className="px-4 py-6 text-center text-slate-500"
                >
                  No hay clientes para mostrar.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
