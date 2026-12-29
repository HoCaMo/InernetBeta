import type { Prisma, PrismaClient } from "@prisma/client";
import { periodoTexto } from "@/app/lib/facturacion";

type Db = PrismaClient | Prisma.TransactionClient;
export type EstadoServicio = "ACTIVO" | "SUSPENDIDO" | "BAJA";

// Código de contrato visible: CTR-0001 (se deriva del id del plan del cliente)
export const codigoContrato = (idServicio: number) =>
  `CTR-${String(idServicio).padStart(4, "0")}`;

export const estadoDe = (s: {
  activo: boolean;
  suspendido: boolean;
}): EstadoServicio =>
  !s.activo ? "BAJA" : s.suspendido ? "SUSPENDIDO" : "ACTIVO";

// Estado del cliente según sus contratos: BAJA si todos están de baja,
// SUSPENDIDO si alguno de los activos está suspendido, si no ACTIVO.
export function estadoCliente(
  servicios: { activo: boolean; suspendido: boolean }[],
): EstadoServicio {
  if (servicios.length > 0 && servicios.every((s) => !s.activo)) return "BAJA";
  if (servicios.some((s) => s.activo && s.suspendido)) return "SUSPENDIDO";
  return "ACTIVO";
}

export const colorEstado: Record<EstadoServicio, string> = {
  ACTIVO: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  SUSPENDIDO: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  BAJA: "bg-red-500/15 text-red-400 border-red-500/30",
};

// Fecha "ahora" en hora de Lima (para periodos y cortes de día/mes)
export function limaAhora(): Date {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: "America/Lima" }),
  );
}
export function periodoActualLima(): string {
  const l = limaAhora();
  return periodoTexto(l.getFullYear(), l.getMonth());
}

// Regla de suspensión: un plan PREPAGO activo está suspendido mientras no tenga
// pagado el mes actual. Cualquier otro plan activo no está suspendido.
export async function sincronizarSuspension(
  db: Db,
  idServicio: number,
): Promise<"SUSPENDIDO" | "REACTIVADO" | null> {
  const s = await db.servicio.findUnique({
    where: { idServicio },
    select: { activo: true, modalidad: true, suspendido: true },
  });
  if (!s || !s.activo) return null;

  let debeSuspender = false;
  if (s.modalidad === "PREPAGO") {
    const pagados = await db.pago.count({
      where: { idServicio, periodo: periodoActualLima(), estado: "PAGADO" },
    });
    debeSuspender = pagados === 0;
  }
  if (debeSuspender === s.suspendido) return null;

  await db.servicio.update({
    where: { idServicio },
    data: {
      suspendido: debeSuspender,
      fechaSuspension: debeSuspender ? new Date() : null,
    },
  });
  return debeSuspender ? "SUSPENDIDO" : "REACTIVADO";
}

// Jefes + trabajador del cliente + su administrador (sin contar a quien hizo el cambio)
export async function notificarEquipo(
  db: Db,
  idCliente: number,
  mensaje: string,
  excluirId?: number,
) {
  try {
    const cliente = await db.cliente.findUnique({
      where: { idCliente },
      select: {
        idAsignadoA: true,
        asignadoA: { select: { idSupervisor: true } },
      },
    });
    const jefes = await db.usuario.findMany({
      where: { rol: "JEFE", activo: true },
      select: { idUsuario: true },
    });
    const ids = new Set<number>(jefes.map((j) => j.idUsuario));
    if (cliente?.idAsignadoA) ids.add(cliente.idAsignadoA);
    if (cliente?.asignadoA?.idSupervisor)
      ids.add(cliente.asignadoA.idSupervisor);
    if (excluirId !== undefined) ids.delete(excluirId);
    if (ids.size > 0) {
      await db.notificacion.createMany({
        data: [...ids].map((id) => ({ idUsuarioDestino: id, mensaje })),
      });
    }
  } catch (e) {
    console.error("No se pudo notificar:", e);
  }
}
