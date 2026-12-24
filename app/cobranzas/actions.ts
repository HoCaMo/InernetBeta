"use server";

import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { marcarPagado } from "@/app/clientes/[id]/actions";

type Res = { ok: boolean; error: string | null };

async function puedeCobrar() {
  const s = await auth();
  return !!s && (s.user.rol === "JEFE" || s.user.rol === "ADMINISTRADOR");
}

// Paga el recibo impago más antiguo del cliente (un mes)
export async function pagarMes(idCliente: number): Promise<Res> {
  if (!(await puedeCobrar())) return { ok: false, error: "No autorizado" };
  const p = await prisma.pago.findFirst({
    where: { idCliente, estado: { not: "PAGADO" } },
    orderBy: { fechaVencimiento: "asc" },
  });
  if (!p) return { ok: false, error: "No hay recibos pendientes" };
  const r = await marcarPagado(p.idPago);
  revalidatePath("/cobranzas");
  return r;
}

// Paga todos los recibos impagos del cliente, del más antiguo al más reciente
export async function pagarDeuda(idCliente: number): Promise<Res> {
  if (!(await puedeCobrar())) return { ok: false, error: "No autorizado" };
  const pagos = await prisma.pago.findMany({
    where: { idCliente, estado: { not: "PAGADO" } },
    orderBy: { fechaVencimiento: "asc" },
  });
  if (pagos.length === 0)
    return { ok: false, error: "No hay recibos pendientes" };
  for (const p of pagos) {
    const r = await marcarPagado(p.idPago);
    if (!r.ok) {
      revalidatePath("/cobranzas");
      return r;
    }
  }
  revalidatePath("/cobranzas");
  return { ok: true, error: null };
}
