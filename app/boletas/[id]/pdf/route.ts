import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import { generarPdfBoleta } from "@/app/lib/boletaPdf";
import { codigoContrato } from "@/app/lib/estados";
import { nombreMes } from "@/app/lib/facturacion";

const fecha = (d: Date) =>
  d.toLocaleDateString("en-GB", { timeZone: "America/Lima" }); // dd/mm/aaaa
const MESES_CORTOS = [
  "Ene.",
  "Feb.",
  "Mar.",
  "Abr.",
  "May.",
  "Jun.",
  "Jul.",
  "Ago.",
  "Set.",
  "Oct.",
  "Nov.",
  "Dic.",
];
const dos = (n: number) => String(n).padStart(2, "0");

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

  const p = b.pago;
  const doc = c.documentos[0];
  const numero = b.numeroSunat
    ? `${b.serieSunat}-${b.numeroSunat}`
    : `${b.serie}-${String(b.idBoleta).padStart(8, "0")}`;

  // Periodo que cubre el recibo: del 1 al último día del mes
  const [anio, mes] = p.periodo.split("-").map(Number);
  const mesValido = Number.isInteger(anio) && mes >= 1 && mes <= 12;
  const periodoDesde = mesValido ? `01/${dos(mes)}/${anio}` : p.periodo;
  const periodoHasta = mesValido
    ? `${dos(new Date(anio, mes, 0).getDate())}/${dos(mes)}/${anio}`
    : p.periodo;

  // Último día de pago: 30-NOVIEMBRE-2026
  const [dv, mv, av] = fecha(p.fechaVencimiento).split("/");
  const ultimoDiaPago = `${dv}-${nombreMes(Number(mv) - 1).toUpperCase()}-${av}`;

  const servicio = p.idServicio
    ? await prisma.servicio.findUnique({
        where: { idServicio: p.idServicio },
        select: { planNombre: true, precioMensual: true },
      })
    : null;

  // Historial: hasta 4 periodos del mismo plan, hasta el de esta boleta
  const previos = p.idServicio
    ? await prisma.pago.findMany({
        where: { idServicio: p.idServicio, periodo: { lte: p.periodo } },
        orderBy: { periodo: "desc" },
        take: 4,
        select: { periodo: true, montoFinal: true },
      })
    : [];
  const historial = previos.length
    ? previos
        .reverse()
        .map((h) => ({
          etiqueta:
            MESES_CORTOS[Number(h.periodo.slice(5, 7)) - 1] ?? h.periodo,
          monto: Number(h.montoFinal),
        }))
    : [
        {
          etiqueta: mesValido ? MESES_CORTOS[mes - 1] : p.periodo,
          monto: Number(b.total),
        },
      ];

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
    periodoDesde,
    periodoHasta,
    ultimoDiaPago,
    fechaEmision: fecha(p.fechaEmision),
    fechaPago: p.fechaPago ? fecha(p.fechaPago) : null,
    codigoServicio: p.idServicio
      ? codigoContrato(p.idServicio)
      : `CLI-${String(c.idCliente).padStart(4, "0")}`,
    tipoDocumento: doc?.tipoDocumento ?? "Documento",
    numeroDocumento: doc?.numeroDocumento ?? "—",
    cliente: `${c.nombre} ${c.apellido ?? ""}`.trim(),
    direccion: c.direccion ?? "",
    tipoServicio: `INTERNET FIBRA ÓPTICA (${c.usoServicio ?? "HOGAR"})`,
    plan: servicio?.planNombre ?? "Plan de internet",
    costoPlan: Number(servicio?.precioMensual ?? b.total),
    concepto: p.concepto,
    monto: Number(p.monto),
    descuento: Number(p.descuento ?? 0),
    base: Number(b.base),
    igv: Number(b.igv),
    total: Number(b.total),
    deudaAnterior: Number(deuda._sum.montoFinal ?? 0),
    historial,
    empresa: {
      nombre: process.env.EMPRESA_NOMBRE || "Empresa",
      ruc: process.env.EMPRESA_RUC || "",
      direccion: process.env.EMPRESA_DIRECCION || "",
      telefono: process.env.EMPRESA_TELEFONO || "",
      metodosPago: (process.env.EMPRESA_METODOS_PAGO ?? "")
        .split("|")
        .map((m) => m.trim())
        .filter(Boolean),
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
