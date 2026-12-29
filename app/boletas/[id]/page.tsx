import { notFound, redirect } from "next/navigation";
import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import { asegurarBoleta, cargarBoleta } from "@/app/lib/boletaDatos";
import BoletaVista from "@/app/components/BoletaVista";
import Imprimir from "./Imprimir";
import Reintentar from "./Reintentar";

export default async function BoletaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session) redirect("/login");

  const idPago = Number((await params).id);
  if (!Number.isInteger(idPago)) notFound();

  const { rol } = session.user;
  // Solo jefe y administrador pueden generar la boleta de un recibo pagado que aún no la tiene
  await asegurarBoleta(idPago, session.user);

  const r = await cargarBoleta(idPago, session.user);
  if (r === "no_encontrado") notFound();
  if (r === "sin_boleta") {
    return (
      <p className="p-8 text-slate-200">
        Este recibo no tiene boleta (aún no está pagado
        {rol === "TRABAJADOR" ? " o todavía no se ha generado" : ""}).
      </p>
    );
  }

  // Boletas del mismo cliente, para ir una por una
  const hermanas = await prisma.boleta.findMany({
    where: { pago: { idCliente: r.idCliente } },
    orderBy: { fechaEmision: "desc" },
    select: { idPago: true },
  });
  const pos = hermanas.findIndex((h) => h.idPago === idPago);
  const nueva = pos > 0 ? hermanas[pos - 1].idPago : null;
  const antigua =
    pos >= 0 && pos < hermanas.length - 1 ? hermanas[pos + 1].idPago : null;

  const puedeReintentar =
    rol !== "TRABAJADOR" && ["PENDIENTE", "ERROR"].includes(r.estadoSunat);

  return (
    <div className="min-h-screen bg-slate-200 px-4 py-6 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-[794px] flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-800 print:hidden">
        <a href="/boletas" className="hover:underline">
          ← Todas las boletas
        </a>
        <a href={`/clientes/${r.idCliente}`} className="hover:underline">
          Ficha del cliente
        </a>
        {antigua && (
          <a href={`/boletas/${antigua}`} className="hover:underline">
            ← Anterior
          </a>
        )}
        {nueva && (
          <a href={`/boletas/${nueva}`} className="hover:underline">
            Siguiente →
          </a>
        )}
        <span className="flex-1" />
        <a
          href={`/boletas/${idPago}/pdf`}
          download
          className="rounded-md bg-emerald-600 px-4 py-1.5 font-medium text-white hover:bg-emerald-500"
        >
          Descargar PDF
        </a>
        <Imprimir />
      </div>

      {r.errorSunat && (
        <p className="mx-auto mb-3 max-w-[794px] text-sm text-red-700 print:hidden">
          Error SUNAT: {r.errorSunat}
        </p>
      )}
      {puedeReintentar && (
        <div className="mx-auto mb-3 max-w-[794px] print:hidden">
          <Reintentar idBoleta={r.idBoleta} />
        </div>
      )}

      <BoletaVista d={r.datos} />
    </div>
  );
}
