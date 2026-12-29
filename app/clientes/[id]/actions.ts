"use server";

import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { emitirBoleta } from "@/app/lib/sunat";
import {
  codigoContrato,
  notificarEquipo,
  sincronizarSuspension,
} from "@/app/lib/estados";

// ---------------------------------------------------------
// ACTIVACIÓN: solo jefe/administrador, define si el cliente está activo.
// (Teléfono y documento ya no se editan directo: se piden por solicitud desde la pestaña Edición.)
// ---------------------------------------------------------
export async function completarInstalacion(
  idCliente: number,
  formData: FormData,
) {
  const session = await auth();
  if (
    !session ||
    (session.user.rol !== "ADMINISTRADOR" && session.user.rol !== "JEFE")
  ) {
    throw new Error(
      "Solo un administrador o el jefe pueden completar este paso",
    );
  }

  const activo = formData.get("activo") === "si";

  const cliente = await prisma.cliente.update({
    where: { idCliente },
    data: { activo },
  });

  if (cliente.idCreadoPor) {
    await prisma.notificacion.create({
      data: {
        idUsuarioDestino: cliente.idCreadoPor,
        mensaje: `${session.user.name} (${session.user.rol}) definió el estado de "${cliente.nombre} ${cliente.apellido}" como activo = ${activo ? "Sí" : "No"}.`,
      },
    });
  }

  revalidatePath(`/clientes/${idCliente}`);
}

// Marca un recibo como pagado y genera su boleta (IGV incluido en el precio).
export async function marcarPagado(idPago: number, notificar = true) {
  const session = await auth();
  const rol = session?.user.rol;
  if (!session || (rol !== "JEFE" && rol !== "ADMINISTRADOR")) {
    return { ok: false, error: "No autorizado" };
  }

  const pago = await prisma.pago.findUnique({
    where: { idPago },
    include: { cliente: { include: { asignadoA: true } } },
  });
  if (!pago) return { ok: false, error: "Recibo no encontrado" };
  if (
    rol === "ADMINISTRADOR" &&
    pago.cliente.asignadoA?.idSupervisor !== session.user.idUsuario
  ) {
    return { ok: false, error: "El cliente no es de tu equipo" };
  }

  const total = Number(pago.montoFinal);
  const base = Math.round((total / 1.18) * 100) / 100;
  const igv = Math.round((total - base) * 100) / 100;

  let idBoleta = 0;
  try {
    await prisma.$transaction(async (tx) => {
      const r = await tx.pago.updateMany({
        where: { idPago, estado: { not: "PAGADO" } },
        data: { estado: "PAGADO", fechaPago: new Date() },
      });
      if (r.count === 0) throw new Error("YA_PAGADO");
      idBoleta = (
        await tx.boleta.create({ data: { idPago, base, igv, total } })
      ).idBoleta;
    });
  } catch (e) {
    const ya = e instanceof Error && e.message === "YA_PAGADO";
    return {
      ok: false,
      error: ya ? "El recibo ya estaba pagado" : "No se pudo registrar el pago",
    };
  }

  // Sincroniza la suspensión y avisa al equipo quién registró el pago
  const cambio = pago.idServicio
    ? await sincronizarSuspension(prisma, pago.idServicio)
    : null;
  const quien = `${session.user.name} (${rol})`;
  const cliente =
    `${pago.cliente.nombre} ${pago.cliente.apellido ?? ""}`.trim();
  const reactivado =
    cambio === "REACTIVADO" && pago.idServicio
      ? ` El contrato ${codigoContrato(pago.idServicio)} quedó REACTIVADO.`
      : "";
  if (notificar) {
    await notificarEquipo(
      prisma,
      pago.idCliente,
      `${quien} registró el pago de "${pago.concepto}" de "${cliente}" — S/ ${total.toFixed(2)}.${reactivado}`,
      session.user.idUsuario,
    );
  } else if (reactivado) {
    await notificarEquipo(
      prisma,
      pago.idCliente,
      `${quien} registró un pago de "${cliente}".${reactivado}`,
      session.user.idUsuario,
    );
  }

  revalidatePath(`/clientes/${pago.idCliente}`);
  const emision = await emitirBoleta(idBoleta);
  return {
    ok: true,
    error: emision.ok
      ? null
      : `Pago registrado, pero la boleta falló: ${emision.error}`,
  };
}
