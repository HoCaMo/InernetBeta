import { notFound, redirect } from "next/navigation";
import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import Image from "next/image";
import Imprimir from "./Imprimir";
import Reintentar from "./Reintentar";

const soles = (v: unknown) => `S/ ${Number(v).toFixed(2)}`;

export default async function BoletaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session) redirect("/login");

  const idPago = Number((await params).id);
  if (!Number.isInteger(idPago)) notFound();

  const previo = await prisma.pago.findUnique({
    where: { idPago },
    include: { boleta: true },
  });
  if (previo?.estado === "PAGADO" && !previo.boleta) {
    const total = Number(previo.montoFinal);
    const base = Math.round((total / 1.18) * 100) / 100;
    await prisma.boleta.upsert({
      where: { idPago },
      update: {},
      create: {
        idPago,
        base,
        igv: Math.round((total - base) * 100) / 100,
        total,
      },
    });
  }

  const boleta = await prisma.boleta.findUnique({
    where: { idPago },
    include: {
      pago: {
        include: {
          cliente: { include: { documentos: true, asignadoA: true } },
        },
      },
    },
  });
  if (!boleta) {
    return (
      <p className="p-8">Este recibo no tiene boleta (aún no está pagado).</p>
    );
  }

  const { pago } = boleta;
  const c = pago.cliente;
  const { rol, idUsuario } = session.user;
  const permitido =
    rol === "JEFE" ||
    (rol === "ADMINISTRADOR" && c.asignadoA?.idSupervisor === idUsuario) ||
    (rol === "TRABAJADOR" && c.idAsignadoA === idUsuario);
  if (!permitido) notFound();

  const doc = c.documentos[0];

  // Boletas del mismo cliente, para ir una por una
  const hermanas = await prisma.boleta.findMany({
    where: { pago: { idCliente: c.idCliente } },
    orderBy: { fechaEmision: "desc" },
    select: { idPago: true },
  });
  const pos = hermanas.findIndex((h) => h.idPago === idPago);
  const nueva = pos > 0 ? hermanas[pos - 1].idPago : null;
  const antigua =
    pos >= 0 && pos < hermanas.length - 1 ? hermanas[pos + 1].idPago : null;

  return (
    <div className="min-h-screen bg-white">
      <main className="mx-auto max-w-xl p-8 text-sm text-black">
        <Image
          src="/logo-rt-verde.png"
          alt="Logo"
          width={56}
          height={61}
          className="mb-3"
        />
        <h1 className="text-lg font-bold" style={{ color: "#073B27" }}>
          BOLETA DE PAGO{" "}
          {boleta.numeroSunat
            ? `${boleta.serieSunat}-${boleta.numeroSunat}`
            : `${boleta.serie}-${String(boleta.idBoleta).padStart(8, "0")}`}
        </h1>
        <p className="text-xs">
          {boleta.estadoSunat === "EMITIDA"
            ? "Boleta de venta electrónica emitida a SUNAT"
            : boleta.estadoSunat === "SIMULADA"
              ? "SIMULADA: prueba sin validez ante SUNAT"
              : "Aún no emitida a SUNAT: documento interno sin validez tributaria"}
        </p>
        {boleta.errorSunat && (
          <p className="text-xs text-red-600">Error: {boleta.errorSunat}</p>
        )}
        {["PENDIENTE", "ERROR"].includes(boleta.estadoSunat) &&
          rol !== "TRABAJADOR" && <Reintentar idBoleta={boleta.idBoleta} />}
        <div className="mt-4 space-y-1">
          <p>
            Fecha:{" "}
            {boleta.fechaEmision.toLocaleDateString("es-PE", {
              timeZone: "America/Lima",
            })}
          </p>
          <p>
            Cliente: {c.nombre} {c.apellido ?? ""}
          </p>
          <p>
            Documento:{" "}
            {doc ? `${doc.tipoDocumento} ${doc.numeroDocumento}` : "—"}
          </p>
          <p>
            Concepto: {pago.concepto} ({pago.periodo})
          </p>
        </div>
        <div className="mt-6 border-t pt-3 text-right">
          <p>Op. gravada: {soles(boleta.base)}</p>
          <p>IGV (18%): {soles(boleta.igv)}</p>
          <p className="font-bold">Total: {soles(boleta.total)}</p>
        </div>
        <nav className="mt-6 flex flex-wrap gap-4 text-xs text-blue-700 print:hidden">
          <a href={`/boletas/${idPago}/pdf`} download className="font-semibold">
            Descargar PDF
          </a>
          <a href="/boletas">← Todas las boletas</a>
          <a href={`/clientes/${c.idCliente}`}>Ficha del cliente</a>
          {antigua && (
            <a href={`/boletas/${antigua}`}>← Boleta anterior del cliente</a>
          )}
          {nueva && <a href={`/boletas/${nueva}`}>Boleta siguiente →</a>}
        </nav>
        <Imprimir />
      </main>
    </div>
  );
}
