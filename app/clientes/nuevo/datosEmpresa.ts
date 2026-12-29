"use server";

import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";

// Guarda la razón social y la dirección fiscal de un cliente con RUC recién creado por el trabajador
// (mientras su solicitud sigue pendiente de aprobación).
export async function completarDatosEmpresa(
  numeroDocumento: string,
  razonSocial: string,
  direccionFiscal: string,
): Promise<{ ok: boolean; error: string | null }> {
  const session = await auth();
  if (!session || session.user.rol !== "TRABAJADOR")
    return { ok: false, error: "No autorizado" };

  const razon = razonSocial.trim();
  const dir = direccionFiscal.trim();
  if (!razon || !dir)
    return {
      ok: false,
      error: "Completa la razón social y la dirección fiscal",
    };

  const doc = await prisma.documentoCliente.findFirst({
    where: { tipoDocumento: "RUC", numeroDocumento: numeroDocumento.trim() },
    include: { cliente: true },
  });
  if (
    !doc ||
    doc.cliente.idCreadoPor !== session.user.idUsuario ||
    doc.cliente.estadoAprobacion !== "PENDIENTE"
  ) {
    return { ok: false, error: "No se encontró el cliente recién creado" };
  }

  await prisma.cliente.update({
    where: { idCliente: doc.idCliente },
    data: {
      razonSocial: razon.slice(0, 150),
      direccionFiscal: dir.slice(0, 200),
    },
  });
  return { ok: true, error: null };
}
