import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import { generarPdfBoleta } from "@/app/lib/boletaPdf";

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

  const bytes = await generarPdfBoleta({
    numero,
    estadoSunat: b.estadoSunat,
    fecha: b.fechaEmision.toLocaleDateString("es-PE", {
      timeZone: "America/Lima",
    }),
    cliente: `${c.nombre} ${c.apellido ?? ""}`.trim(),
    documento: doc ? `${doc.tipoDocumento} ${doc.numeroDocumento}` : "—",
    concepto: b.pago.concepto,
    periodo: b.pago.periodo,
    base: Number(b.base),
    igv: Number(b.igv),
    total: Number(b.total),
    empresa: {
      nombre: process.env.EMPRESA_NOMBRE || "Empresa",
      ruc: process.env.EMPRESA_RUC || "",
      direccion: process.env.EMPRESA_DIRECCION || "",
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
