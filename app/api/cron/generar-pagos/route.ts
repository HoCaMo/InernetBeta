import { NextResponse } from "next/server";
import { prisma } from "@/app/lib/db";
import { mesSiguiente } from "@/app/lib/facturacion";
import { emitirPeriodo } from "@/app/lib/emision";
import {
  codigoContrato,
  notificarEquipo,
  sincronizarSuspension,
} from "@/app/lib/estados";

const DIAS_GRACIA = 7;

// Vercel Cron llama esta ruta una vez al día (ver vercel.json). Protegida con CRON_SECRET.
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const hoy = new Date();
  const resultados = {
    emitidos: 0,
    vencidos: 0,
    aPrepago: 0,
    suspendidos: 0,
    reactivados: 0,
  };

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
      activo: true,
      pagos: { some: { estado: "VENCIDO", fechaVencimiento: { lt: limite } } },
    },
    include: { cliente: true },
  });
  for (const s of morosos) {
    await prisma.$transaction([
      prisma.servicio.update({
        where: { idServicio: s.idServicio },
        data: { modalidad: "PREPAGO" },
      }),
      // Los recibos de meses que aún no empiezan se anulan (en prepago no son deuda)
      prisma.pago.deleteMany({
        where: {
          idServicio: s.idServicio,
          estado: "PENDIENTE",
          fechaCobro: { gt: hoy },
        },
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
    resultados.emitidos = (await emitirPeriodo(anio, mes)).emitidos;
  }

  // 4) Suspensión: un plan PREPAGO sin el mes actual pagado queda SUSPENDIDO; al pagar se reactiva
  const candidatos = await prisma.servicio.findMany({
    where: {
      activo: true,
      OR: [{ modalidad: "PREPAGO" }, { suspendido: true }],
    },
    include: { cliente: { select: { nombre: true, apellido: true } } },
  });
  for (const s of candidatos) {
    const cambio = await sincronizarSuspension(prisma, s.idServicio);
    if (!cambio) continue;
    const nombre = `${s.cliente.nombre} ${s.cliente.apellido ?? ""}`.trim();
    await notificarEquipo(
      prisma,
      s.idCliente,
      cambio === "SUSPENDIDO"
        ? `El contrato ${codigoContrato(s.idServicio)} de "${nombre}" quedó SUSPENDIDO: prepago sin el mes pagado.`
        : `El contrato ${codigoContrato(s.idServicio)} de "${nombre}" fue REACTIVADO.`,
    );
    if (cambio === "SUSPENDIDO") resultados.suspendidos++;
    else resultados.reactivados++;
  }

  return NextResponse.json({
    ok: true,
    fecha: hoy.toISOString(),
    ...resultados,
  });
}
