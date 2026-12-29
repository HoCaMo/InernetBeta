import type { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/db";
import {
  fechaCobroDe,
  fechaVencimientoDe,
  nombreMes,
  periodoTexto,
} from "@/app/lib/facturacion";

// Emite el recibo de un periodo para cada plan POSTPAGO activo que aún no lo tenga.
// `ambito` limita los clientes (por ejemplo, solo el equipo de un administrador).
export async function emitirPeriodo(
  anio: number,
  mes: number, // 0 = enero
  ambito: Prisma.ClienteWhereInput = {},
): Promise<{ emitidos: number; yaExistian: number }> {
  const periodo = periodoTexto(anio, mes);
  const hoy = new Date();

  const servicios = await prisma.servicio.findMany({
    where: {
      modalidad: "POSTPAGO",
      activo: true,
      cliente: {
        AND: [ambito, { estadoAprobacion: "ACEPTADO", activo: true }],
      },
    },
    include: { cliente: true },
  });

  let emitidos = 0;
  let yaExistian = 0;
  for (const s of servicios) {
    const existe = await prisma.pago.findFirst({
      where: { idServicio: s.idServicio, periodo },
    });
    if (existe) {
      yaExistian++;
      continue;
    }
    const precio = Number(s.precioMensual);
    const vencimiento = fechaVencimientoDe(anio, mes, s.diaVencimiento);

    await prisma.pago.create({
      data: {
        idCliente: s.idCliente,
        idServicio: s.idServicio,
        periodo,
        concepto: `Mensualidad de ${nombreMes(mes)} — ${s.planNombre ?? "Plan"}`,
        monto: precio,
        descuento: 0,
        montoFinal: precio,
        fechaEmision: hoy,
        fechaCobro: fechaCobroDe(anio, mes, s.diaCobro),
        fechaVencimiento: vencimiento,
        estado: "PENDIENTE",
      },
    });

    if (s.cliente.idAsignadoA) {
      await prisma.notificacion.create({
        data: {
          idUsuarioDestino: s.cliente.idAsignadoA,
          mensaje: `Se emitió el recibo de ${nombreMes(mes)} (${s.planNombre ?? "plan"}) de "${s.cliente.nombre} ${s.cliente.apellido ?? ""}". Vence el ${vencimiento.toLocaleDateString("es-PE")}.`,
        },
      });
    }
    emitidos++;
  }
  return { emitidos, yaExistian };
}
