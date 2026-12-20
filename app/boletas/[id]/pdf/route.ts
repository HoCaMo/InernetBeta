import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import { generarPdfBoleta } from "@/app/lib/boletaPdf";
import { nombreMes } from "@/app/lib/facturacion";

const fecha = (d: Date) =>
  d.toLocaleDateString("en-GB", { timeZone: "America/Lima" }); // dd/mm/aaaa

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) return new Response("No autorizado", { status: 401 });

  const idPago = Number((await params).id);
  if (!Number.isInteger(idPago))
    return new Response("No encontrado", { status: 404 });

  const b = await prisma.boleta.findUnique({
    where: { idPago },
    include: {
      pago: {
        include: {
          cliente: { include: { documentos: true, asignadoA: true } },
        },
      },
    },
  });
  if (!b) return new Response("Este recibo no tiene boleta", { status: 404 });

  const c = b.pago.cliente;
  const { rol, idUsuario } = session.user;
  const permitido =
    rol === "JEFE" ||
    (rol === "ADMINISTRADOR" && c.asignadoA?.idSupervisor === idUsuario) ||
    (rol === "TRABAJADOR" && c.idAsignadoA === idUsuario);
  if (!permitido) return new Response("No encontrado", { status: 404 });

  const doc = c.documentos[0];
  const numero = b.numeroSunat
    ? `${b.serieSunat}-${b.numeroSunat}`
    : `${b.serie}-${String(b.idBoleta).padStart(8, "0")}`;

  const p = b.pago;
  const [anio, mes] = p.periodo.split("-").map(Number);
  const mesTexto =
    mes >= 1 && mes <= 12
      ? `${nombreMes(mes - 1).replace(/^./, (x) => x.toUpperCase())} ${anio}`
      : p.periodo;

  const servicio = p.idServicio
    ? await prisma.servicio.findUnique({
        where: { idServicio: p.idServicio },
        select: { planNombre: true },
      })
    : null;
  const deuda = await prisma.pago.aggregate({
    where: {
      idCliente: c.idCliente,
      estado: { not: "PAGADO" },
      periodo: { lt: p.periodo },
    },
    _sum: { montoFinal: true },
  });

  const bytes = await generarPdfBoleta({
    numero,
    estadoSunat: b.estadoSunat,
    mesTexto,
    fechaEmision: fecha(p.fechaEmision),
    fechaVencimiento: fecha(p.fechaVencimiento),
    fechaPago: p.fechaPago ? fecha(p.fechaPago) : null,
    cliente: `${c.nombre} ${c.apellido ?? ""}`.trim(),
    documento: doc ? `${doc.tipoDocumento} ${doc.numeroDocumento}` : "—",
    direccion: c.direccion ?? "",
    idCliente: c.idCliente,
    plan: servicio?.planNombre ?? "de internet",
    concepto: p.concepto,
    monto: Number(p.monto),
    descuento: Number(p.descuento ?? 0),
    base: Number(b.base),
    igv: Number(b.igv),
    total: Number(b.total),
    deudaAnterior: Number(deuda._sum.montoFinal ?? 0),
    empresa: {
      nombre: process.env.EMPRESA_NOMBRE || "Empresa",
      ruc: process.env.EMPRESA_RUC || "",
      direccion: process.env.EMPRESA_DIRECCION || "",
      telefono: process.env.EMPRESA_TELEFONO || "",
    },
  });

  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  return new Response(ab, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="boleta-${numero}.pdf"`,
    },
  });
}
