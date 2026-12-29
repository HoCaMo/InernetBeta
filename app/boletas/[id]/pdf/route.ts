import { auth } from "@/auth";
import { generarPdfBoleta } from "@/app/lib/boletaPdf";
import { cargarBoleta } from "@/app/lib/boletaDatos";

// Solo lectura: el trabajador también puede descargar las boletas de sus clientes.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) return new Response("No autorizado", { status: 401 });

  const idPago = Number((await params).id);
  if (!Number.isInteger(idPago))
    return new Response("No encontrado", { status: 404 });

  const r = await cargarBoleta(idPago, session.user);
  if (r === "no_encontrado")
    return new Response("No encontrado", { status: 404 });
  if (r === "sin_boleta")
    return new Response("Este recibo no tiene boleta", { status: 404 });

  const bytes = await generarPdfBoleta(r.datos);
  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  return new Response(ab, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="boleta-${r.datos.numero}.pdf"`,
    },
  });
}
