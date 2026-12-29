import { prisma } from "@/app/lib/db";

// SUNAT_MODO=real usa la API; cualquier otro valor (o vacío) SIMULA la emisión.
const CODIGO_DOC: Record<string, string> = {
  DNI: "1",
  CE: "4",
  RUC: "6",
  PASAPORTE: "7",
};

export async function emitirBoleta(
  idBoleta: number,
): Promise<{ ok: boolean; error: string | null }> {
  // Reclama la boleta: evita emitir dos veces con doble clic
  const claim = await prisma.boleta.updateMany({
    where: { idBoleta, estadoSunat: { in: ["PENDIENTE", "ERROR"] } },
    data: { estadoSunat: "ENVIANDO", errorSunat: null },
  });
  if (claim.count === 0) return { ok: true, error: null };

  try {
    const b = await prisma.boleta.findUniqueOrThrow({
      where: { idBoleta },
      include: {
        pago: { include: { cliente: { include: { documentos: true } } } },
      },
    });
    const serie = process.env.SUNAT_SERIE_BOLETA || b.serie;

    if (process.env.SUNAT_MODO !== "real") {
      await prisma.boleta.update({
        where: { idBoleta },
        data: {
          estadoSunat: "SIMULADA",
          serieSunat: serie,
          numeroSunat: String(idBoleta).padStart(8, "0"),
        },
      });
      return { ok: true, error: null };
    }

    const url = process.env.SUNAT_API_URL;
    const key = process.env.SUNAT_API_KEY;
    const secret = process.env.SUNAT_API_SECRET;
    if (!url || !key || !secret)
      throw new Error("Faltan SUNAT_API_URL, SUNAT_API_KEY o SUNAT_API_SECRET");

    const cli = b.pago.cliente;
    const doc = cli.documentos[0];
    if (!doc) throw new Error("El cliente no tiene documento de identidad");

    const payload: Record<string, unknown> = {
      serie,
      fecha_emision: new Date().toLocaleDateString("en-CA", {
        timeZone: "America/Lima",
      }),
      tipo_operacion: "0101",
      tipo_moneda: "PEN",
      forma_pago: "Contado",
      cliente: {
        tipo_doc: CODIGO_DOC[doc.tipoDocumento] ?? "1",
        num_doc: doc.numeroDocumento,
        // Clientes con RUC: razón social y dirección fiscal (si no las tienen, nombre y dirección de instalación)
        razon_social:
          doc.tipoDocumento === "RUC" && cli.razonSocial
            ? cli.razonSocial
            : `${cli.nombre} ${cli.apellido ?? ""}`.trim(),
        direccion:
          (doc.tipoDocumento === "RUC" && cli.direccionFiscal
            ? cli.direccionFiscal
            : cli.direccion) ?? "",
      },
      items: [
        {
          descripcion: b.pago.concepto,
          unidad: "ZZ",
          cantidad: 1,
          precio_unitario: Number(b.total), // incluye IGV
          tip_afe_igv: "10",
          ...(process.env.SUNAT_PRODUCTO_CODIGO
            ? { cod_producto_sunat: process.env.SUNAT_PRODUCTO_CODIGO }
            : {}),
        },
      ],
    };
    if (process.env.SUNAT_ENVIO === "resumen") payload.solo_registro = true;

    const res = await fetch(`${url.replace(/\/$/, "")}/boletas`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Api-Key": key,
        "X-Api-Secret": secret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    const raw = await res.json().catch(() => ({}));
    const exito = raw.estado === "exito" || raw.success === true;
    const datos = raw.datos ?? raw.data ?? {};
    if (!res.ok || !exito)
      throw new Error(
        String(raw.mensaje ?? raw.message ?? `Error ${res.status}`),
      );

    await prisma.boleta.update({
      where: { idBoleta },
      data: {
        estadoSunat: "EMITIDA",
        serieSunat: datos.serie ?? serie,
        numeroSunat: String(datos.correlativo ?? datos.numero ?? ""),
        idExterno: datos.id != null ? String(datos.id) : null,
      },
    });
    return { ok: true, error: null };
  } catch (e) {
    const msg = (e instanceof Error ? e.message : "Error desconocido").slice(
      0,
      300,
    );
    await prisma.boleta.update({
      where: { idBoleta },
      data: { estadoSunat: "ERROR", errorSunat: msg },
    });
    return { ok: false, error: msg };
  }
}
