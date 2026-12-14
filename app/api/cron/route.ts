import { NextResponse } from "next/server";
import { prisma } from "@/app/lib/db";
import {
  periodoTexto,
  mesSiguiente,
  nombreMes,
  fechaVencimientoDe,
  fechaCobroDe,
} from "@/app/lib/facturacion";

const DIAS_GRACIA = 7;

// Vercel Cron llama esta ruta una vez al día (ver vercel.json). Protegida con CRON_SECRET.
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const hoy = new Date();
  const resultados = { emitidos: 0, vencidos: 0, aPrepago: 0 };

  // 1) Marca como VENCIDO lo pendiente cuya fecha ya pasó
  const vencidos = await prisma.pago.updateMany({
    where: { estado: "PENDIENTE", fechaVencimiento: { lt: hoy } },
    data: { estado: "VENCIDO" },
  });
  resultados.vencidos = vencidos.count;

  // 2) Pasados los días de gracia: POSTPAGO -> PREPAGO
  const limite = new Date(hoy.getTime() - DIAS_GRACIA * 86_400_000);
  const morosos = await prisma.servicio.findMany({
    where: {
      modalidad: "POSTPAGO",
      pagos: { some: { estado: "VENCIDO", fechaVencimiento: { lt: limite } } },
    },
    include: { cliente: true },
  });
  for (const s of morosos) {
    await prisma.$transaction([
      prisma.servicio.update({ where: { idServicio: s.idServicio }, data: { modalidad: "PREPAGO" } }),
      // Los recibos de meses que aún no empiezan se anulan (en prepago no son deuda)
      prisma.pago.deleteMany({
        where: { idServicio: s.idServicio, estado: "PENDIENTE", fechaCobro: { gt: hoy } },
      }),
    ]);
    if (s.cliente.idAsignadoA) {
      await prisma.notificacion.create({
        data: {
          idUsuarioDestino: s.cliente.idAsignadoA,
          mensaje: `El plan ${s.planNombre ?? ""} de "${s.cliente.nombre}" pasó a PREPAGO por falta de pago.`,
        },
      });
    }
    resultados.aPrepago++;
  }

  // 3) El día 20: emite el recibo del mes siguiente (solo POSTPAGO)
  if (hoy.getDate() === 20) {
    const { anio, mes } = mesSiguiente(hoy.getFullYear(), hoy.getMonth());
    const periodo = periodoTexto(anio, mes);

    const servicios = await prisma.servicio.findMany({
      where: { modalidad: "POSTPAGO", cliente: { estadoAprobacion: "ACEPTADO", activo: true } },
      include: { cliente: true },
    });

    for (const s of servicios) {
      const yaExiste = await prisma.pago.findFirst({
        where: { idServicio: s.idServicio, periodo },
      });
      if (yaExiste) continue;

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
            mensaje: `Se emitió el recibo de ${nombreMes(mes)} (${s.planNombre ?? "plan"}) de "${s.cliente.nombre} ${s.cliente.apellido}". Vence el ${vencimiento.toLocaleDateString("es-PE")}.`,
          },
        });
      }
      resultados.emitidos++;
    }
  }

  return NextResponse.json({ ok: true, fecha: hoy.toISOString(), ...resultados });
}
