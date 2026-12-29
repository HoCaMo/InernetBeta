"use server";

import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { marcarPagado } from "@/app/clientes/[id]/actions";
import { registrarPrepago } from "@/app/clientes/[id]/cobranza";
import { emitirPeriodo } from "@/app/lib/emision";
import { ambitoClientes } from "@/app/lib/cobranzas";
import { notificarEquipo, periodoActualLima } from "@/app/lib/estados";

type Res = { ok: boolean; error: string | null };

async function sesionCobro() {
  const s = await auth();
  return s && (s.user.rol === "JEFE" || s.user.rol === "ADMINISTRADOR")
    ? s
    : null;
}

// Paga el recibo impago más antiguo; si no hay recibos y el plan es prepago, registra el mes
export async function pagarMes(idCliente: number): Promise<Res> {
  if (!(await sesionCobro())) return { ok: false, error: "No autorizado" };
  const p = await prisma.pago.findFirst({
    where: { idCliente, estado: { not: "PAGADO" } },
    orderBy: { fechaVencimiento: "asc" },
  });
  let r: Res;
  if (p) {
    r = await marcarPagado(p.idPago);
  } else {
    const s = await prisma.servicio.findFirst({
      where: {
        idCliente,
        activo: true,
        modalidad: "PREPAGO",
        pagos: { none: { periodo: periodoActualLima(), estado: "PAGADO" } },
      },
      orderBy: { idServicio: "asc" },
    });
    if (!s) return { ok: false, error: "No hay recibos pendientes" };
    r = await registrarPrepago(s.idServicio);
  }
  revalidatePath("/cobranzas");
  return r;
}

// Paga todos los recibos impagos del cliente, del más antiguo al más reciente (un solo aviso al equipo)
export async function pagarDeuda(idCliente: number): Promise<Res> {
  const s = await sesionCobro();
  if (!s) return { ok: false, error: "No autorizado" };
  const pagos = await prisma.pago.findMany({
    where: { idCliente, estado: { not: "PAGADO" } },
    orderBy: { fechaVencimiento: "asc" },
  });
  if (pagos.length === 0)
    return { ok: false, error: "No hay recibos pendientes" };

  let pagados = 0;
  let suma = 0;
  let falla: Res | null = null;
  for (const p of pagos) {
    const r = await marcarPagado(p.idPago, false);
    if (!r.ok) {
      falla = r;
      break;
    }
    pagados++;
    suma += Number(p.montoFinal);
  }
  if (pagados > 0) {
    const c = await prisma.cliente.findUnique({
      where: { idCliente },
      select: { nombre: true, apellido: true },
    });
    await notificarEquipo(
      prisma,
      idCliente,
      `${s.user.name} (${s.user.rol}) registró el pago de ${pagados} recibo(s) de "${c?.nombre ?? ""} ${c?.apellido ?? ""}" — total S/ ${suma.toFixed(2)}.`,
      s.user.idUsuario,
    );
  }
  revalidatePath("/cobranzas");
  return falla ?? { ok: true, error: null };
}

// Emisión manual de un periodo (el jefe para todos; el administrador solo para su equipo)
export async function generarPeriodo(
  anio: number,
  mes: number,
): Promise<{ ok: boolean; error: string | null; mensaje: string | null }> {
  const s = await sesionCobro();
  if (!s) return { ok: false, error: "No autorizado", mensaje: null };
  if (
    !Number.isInteger(anio) ||
    !Number.isInteger(mes) ||
    mes < 0 ||
    mes > 11 ||
    anio < 2024 ||
    anio > 2100
  ) {
    return { ok: false, error: "Periodo inválido", mensaje: null };
  }
  const r = await emitirPeriodo(anio, mes, ambitoClientes(s.user));
  revalidatePath("/cobranzas");
  return {
    ok: true,
    error: null,
    mensaje: `Se emitieron ${r.emitidos} recibo(s). Ya existían ${r.yaExistian}.`,
  };
}
