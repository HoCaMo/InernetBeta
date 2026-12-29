"use server";

import { prisma } from "@/app/lib/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { emitirBoleta } from "@/app/lib/sunat";
import {
  fechaCobroDe,
  fechaVencimientoDe,
  mesSiguiente,
  nombreMes,
  periodoTexto,
} from "@/app/lib/facturacion";
import { planDisponibleParaUsuario } from "@/app/lib/planes";
import {
  codigoContrato,
  notificarEquipo,
  sincronizarSuspension,
} from "@/app/lib/estados";

const fallo = (error: string) => ({ ok: false, error });
const listo = { ok: true, error: null };

async function acceso(idCliente: number) {
  const session = await auth();
  if (!session) return null;
  const c = await prisma.cliente.findUnique({
    where: { idCliente },
    include: { asignadoA: true },
  });
  if (!c) return null;
  const { rol, idUsuario } = session.user;
  const ok =
    rol === "JEFE" ||
    (rol === "ADMINISTRADOR" && c.asignadoA?.idSupervisor === idUsuario) ||
    (rol === "TRABAJADOR" && c.idAsignadoA === idUsuario);
  return ok ? { session, cliente: c } : null;
}

export async function solicitarProrroga(idPago: number, dias: number) {
  const pago = await prisma.pago.findUnique({ where: { idPago } });
  const a = pago && (await acceso(pago.idCliente));
  if (!pago || !a || a.session.user.rol === "JEFE")
    return fallo("No autorizado");
  if (!Number.isInteger(dias) || dias < 1 || dias > 7)
    return fallo("Los días deben ser de 1 a 7");
  if (
    pago.estado !== "PENDIENTE" ||
    pago.fechaVencimiento < new Date() ||
    pago.prorrogado
  ) {
    return fallo("Solo se puede pedir una vez y antes del vencimiento");
  }
  const previa = await prisma.solicitud.findFirst({
    where: {
      tipo: "PRORROGA_PAGO",
      estado: { not: "RECHAZADA" },
      datosPropuestos: { path: ["idPago"], equals: idPago },
    },
  });
  if (previa) return fallo("Ya hay una prórroga para este recibo");

  const { idUsuario, rol, name } = a.session.user;
  const jefes = await prisma.usuario.findMany({
    where: { rol: "JEFE", activo: true },
  });
  const destinos = jefes.map((j) => j.idUsuario);
  if (rol === "TRABAJADOR" && a.cliente.asignadoA?.idSupervisor) {
    destinos.push(a.cliente.asignadoA.idSupervisor);
  }
  await prisma.$transaction([
    prisma.solicitud.create({
      data: {
        tipo: "PRORROGA_PAGO",
        idSolicitante: idUsuario,
        idCliente: pago.idCliente,
        idServicio: pago.idServicio,
        datosPropuestos: { idPago, dias },
      },
    }),
    prisma.notificacion.createMany({
      data: destinos.map((id) => ({
        idUsuarioDestino: id,
        mensaje: `${name} (${rol}) pidió ${dias} día(s) de prórroga para "${a.cliente.nombre}". Resuélvela en su ficha, pestaña Planes.`,
      })),
    }),
  ]);
  revalidatePath(`/clientes/${pago.idCliente}`);
  return listo;
}

export async function resolverProrroga(
  idSolicitud: number,
  decision: "ACEPTADA" | "RECHAZADA",
) {
  const s = await prisma.solicitud.findUnique({
    where: { idSolicitud },
    include: { solicitante: true },
  });
  if (!s || s.tipo !== "PRORROGA_PAGO" || !s.idCliente)
    return fallo("Solicitud no válida");
  const a = await acceso(s.idCliente);
  if (!a || a.session.user.rol === "TRABAJADOR") return fallo("No autorizado");
  if (s.solicitante.rol === "ADMINISTRADOR" && a.session.user.rol !== "JEFE") {
    return fallo("Solo el jefe puede resolverla");
  }
  const { idPago, dias } = s.datosPropuestos as {
    idPago: number;
    dias: number;
  };

  const gano = await prisma.$transaction(async (tx) => {
    const r = await tx.solicitud.updateMany({
      where: { idSolicitud, estado: "PENDIENTE" },
      data: {
        estado: decision,
        idResolutor: a.session.user.idUsuario,
        fechaResolucion: new Date(),
      },
    });
    if (r.count === 0) return false;
    const pago = await tx.pago.findUnique({ where: { idPago } });
    if (decision === "ACEPTADA" && pago && pago.estado !== "PAGADO") {
      const nueva = new Date(
        pago.fechaVencimiento.getTime() + dias * 86_400_000,
      );
      await tx.pago.update({
        where: { idPago },
        data: {
          fechaVencimiento: nueva,
          prorrogado: true,
          estado: nueva > new Date() ? "PENDIENTE" : "VENCIDO",
        },
      });
    }
    await tx.notificacion.create({
      data: {
        idUsuarioDestino: s.idSolicitante,
        mensaje: `La prórroga de "${a.cliente.nombre}" fue ${decision === "ACEPTADA" ? "aceptada" : "rechazada"} por ${a.session.user.name} (${a.session.user.rol}).`,
      },
    });
    return true;
  });
  revalidatePath(`/clientes/${s.idCliente}`);
  return gano ? listo : fallo("Ya fue resuelta");
}

// Prepago: cada pago activa un mes (el primero sin recibo, desde el actual).
export async function registrarPrepago(idServicio: number) {
  const s = await prisma.servicio.findUnique({
    where: { idServicio },
    include: { pagos: true },
  });
  const a = s && (await acceso(s.idCliente));
  if (!s || !a || a.session.user.rol === "TRABAJADOR")
    return fallo("No autorizado");
  if (s.modalidad !== "PREPAGO" || !s.activo)
    return fallo("El plan no es prepago o está dado de baja");

  const hoy = new Date();
  let m = { anio: hoy.getFullYear(), mes: hoy.getMonth() };
  const usados = new Set(s.pagos.map((p) => p.periodo));
  while (usados.has(periodoTexto(m.anio, m.mes)))
    m = mesSiguiente(m.anio, m.mes);

  const total = Number(s.precioMensual);
  const base = Math.round((total / 1.18) * 100) / 100;
  let cambio: Awaited<ReturnType<typeof sincronizarSuspension>> = null;
  try {
    const nuevo = await prisma.pago.create({
      include: { boleta: true },
      data: {
        idCliente: s.idCliente,
        idServicio,
        periodo: periodoTexto(m.anio, m.mes),
        concepto: `Prepago de ${nombreMes(m.mes)} — ${s.planNombre ?? "Plan"}`,
        monto: total,
        montoFinal: total,
        fechaEmision: hoy,
        fechaCobro: hoy,
        fechaVencimiento: fechaVencimientoDe(m.anio, m.mes, s.diaVencimiento),
        fechaPago: hoy,
        estado: "PAGADO",
        boleta: {
          create: { base, igv: Math.round((total - base) * 100) / 100, total },
        },
      },
    });
    if (nuevo.boleta) await emitirBoleta(nuevo.boleta.idBoleta);
    cambio = await sincronizarSuspension(prisma, idServicio);
  } catch {
    return fallo("No se pudo registrar el prepago");
  }
  await notificarEquipo(
    prisma,
    s.idCliente,
    `${a.session.user.name} (${a.session.user.rol}) registró el pago prepago de ${nombreMes(m.mes)} de "${a.cliente.nombre} ${a.cliente.apellido ?? ""}" (contrato ${codigoContrato(idServicio)}) — S/ ${total.toFixed(2)}.${cambio === "REACTIVADO" ? " El contrato quedó REACTIVADO." : ""}`,
    a.session.user.idUsuario,
  );
  revalidatePath(`/clientes/${s.idCliente}`);
  return listo;
}

export async function reintentarEmision(idBoleta: number) {
  const b = await prisma.boleta.findUnique({
    where: { idBoleta },
    include: { pago: true },
  });
  const a = b && (await acceso(b.pago.idCliente));
  if (!b || !a || a.session.user.rol === "TRABAJADOR")
    return fallo("No autorizado");
  const r = await emitirBoleta(idBoleta);
  revalidatePath(`/boletas/${b.idPago}`);
  return r.ok ? listo : fallo(r.error ?? "Error");
}

// Cambio de modalidad (JEFE o ADMINISTRADOR del equipo), solo si el mes actual no está pagado.
// POSTPAGO -> PREPAGO: cambio directo.
// PREPAGO -> POSTPAGO: plan nuevo del catálogo; el plan prepago queda dado de baja (historial)
// y el recibo impago del mes pasa al plan nuevo con su precio.
export async function cambiarModalidad(
  idServicio: number,
  destino: "PREPAGO" | "POSTPAGO",
  idPlan?: number,
) {
  const s = await prisma.servicio.findUnique({
    where: { idServicio },
    include: { pagos: true },
  });
  const a = s && (await acceso(s.idCliente));
  if (!s || !a || a.session.user.rol === "TRABAJADOR")
    return fallo("No autorizado");
  if (!s.activo) return fallo("Este plan está dado de baja");
  if (s.modalidad === destino) return fallo("El plan ya está en esa modalidad");

  const hoy = new Date();
  const lima = new Date(
    hoy.toLocaleString("en-US", { timeZone: "America/Lima" }),
  );
  const anio = lima.getFullYear();
  const mes = lima.getMonth();
  const periodo = periodoTexto(anio, mes);
  if (s.pagos.some((p) => p.periodo === periodo && p.estado === "PAGADO")) {
    return fallo("El mes actual ya está pagado: no se puede cambiar");
  }
  // Avisa a los demás involucrados (jefes, administrador del equipo y trabajador del cliente),
  // sin notificar a quien hizo el cambio.
  const quien = `${a.session.user.name} (${a.session.user.rol})`;
  const avisar = async (mensaje: string) => {
    try {
      const jefes = await prisma.usuario.findMany({
        where: { rol: "JEFE", activo: true },
        select: { idUsuario: true },
      });
      const ids = new Set<number>(jefes.map((j) => j.idUsuario));
      if (a.cliente.idAsignadoA) ids.add(a.cliente.idAsignadoA);
      if (a.cliente.asignadoA?.idSupervisor)
        ids.add(a.cliente.asignadoA.idSupervisor);
      ids.delete(a.session.user.idUsuario);
      if (ids.size > 0) {
        await prisma.notificacion.createMany({
          data: [...ids].map((id) => ({ idUsuarioDestino: id, mensaje })),
        });
      }
    } catch (e) {
      console.error("No se pudo notificar el cambio de modalidad:", e);
    }
  };

  try {
    if (destino === "PREPAGO") {
      await prisma.$transaction([
        prisma.servicio.update({
          where: { idServicio },
          data: { modalidad: "PREPAGO" },
        }),
        prisma.pago.deleteMany({
          where: { idServicio, estado: "PENDIENTE", fechaCobro: { gt: hoy } },
        }),
      ]);
      const cambioSusp = await sincronizarSuspension(prisma, idServicio);
      await avisar(
        `${quien} cambió de POSTPAGO a PREPAGO el plan ${s.planNombre ?? ""} de "${a.cliente.nombre} ${a.cliente.apellido ?? ""}".${cambioSusp === "SUSPENDIDO" ? ` El contrato ${codigoContrato(idServicio)} quedó SUSPENDIDO hasta que pague el mes.` : ""}`,
      );
    } else {
      if (!idPlan) return fallo("Elige el plan nuevo");
      const plan = await planDisponibleParaUsuario(
        idPlan,
        a.session.user.idUsuario,
        a.session.user.rol,
      );
      const finDeHoy = new Date(hoy);
      finDeHoy.setHours(23, 59, 59, 0);
      const vence = fechaVencimientoDe(anio, mes, s.diaVencimiento);

      await prisma.$transaction(async (tx) => {
        const nuevo = await tx.servicio.create({
          data: {
            idCliente: s.idCliente,
            idPlan: plan.idPlan,
            planNombre: plan.nombre,
            precioMensual: plan.precioMensual,
            modalidad: "POSTPAGO",
            diaCobro: s.diaCobro,
            diaVencimiento: s.diaVencimiento,
            fechaHoraInstalacion: s.fechaHoraInstalacion,
            tipoAccion: s.tipoAccion,
            tipoInstalacion: s.tipoInstalacion,
          },
        });
        await tx.servicio.update({
          where: { idServicio },
          data: { activo: false, fechaBaja: hoy },
        });

        const datos = {
          idServicio: nuevo.idServicio,
          concepto: `Mensualidad de ${nombreMes(mes)} — ${plan.nombre}`,
          monto: plan.precioMensual,
          descuento: 0,
          montoFinal: plan.precioMensual,
          estado: "PENDIENTE" as const,
          fechaVencimiento: vence > finDeHoy ? vence : finDeHoy,
        };
        const impago = s.pagos.find(
          (p) => p.periodo === periodo && p.estado !== "PAGADO",
        );
        if (impago) {
          await tx.pago.update({
            where: { idPago: impago.idPago },
            data: datos,
          });
        } else {
          await tx.pago.create({
            data: {
              ...datos,
              idCliente: s.idCliente,
              periodo,
              fechaEmision: hoy,
              fechaCobro: fechaCobroDe(anio, mes, s.diaCobro),
            },
          });
        }
      });
      await avisar(
        `${quien} cambió de PREPAGO a POSTPAGO a "${a.cliente.nombre} ${a.cliente.apellido ?? ""}", con el plan nuevo ${plan.nombre}.`,
      );
    }
  } catch (e) {
    return fallo(
      e instanceof Error ? e.message : "No se pudo cambiar la modalidad",
    );
  }
  revalidatePath(`/clientes/${s.idCliente}`);
  return listo;
}

// Asigna (o quita) el cobrador de un contrato. El administrador solo puede elegir gente de su equipo.
export async function asignarCobrador(
  idServicio: number,
  idCobrador: number | null,
) {
  const s = await prisma.servicio.findUnique({ where: { idServicio } });
  const a = s && (await acceso(s.idCliente));
  if (!s || !a || a.session.user.rol === "TRABAJADOR")
    return fallo("No autorizado");

  if (idCobrador !== null) {
    const u = await prisma.usuario.findUnique({
      where: { idUsuario: idCobrador },
    });
    if (!u || !u.activo || u.rol === "JEFE") return fallo("Cobrador no válido");
    if (
      a.session.user.rol === "ADMINISTRADOR" &&
      u.idUsuario !== a.session.user.idUsuario &&
      u.idSupervisor !== a.session.user.idUsuario
    ) {
      return fallo("Solo puedes elegir personas de tu equipo");
    }
  }
  await prisma.servicio.update({ where: { idServicio }, data: { idCobrador } });
  revalidatePath(`/clientes/${s.idCliente}`);
  revalidatePath("/cobranzas");
  return listo;
}

// Da de baja un contrato: ya no genera recibos ni cuenta como activo. Las deudas pasadas se conservan.
export async function darDeBaja(idServicio: number) {
  const s = await prisma.servicio.findUnique({ where: { idServicio } });
  const a = s && (await acceso(s.idCliente));
  if (!s || !a || a.session.user.rol === "TRABAJADOR")
    return fallo("No autorizado");
  if (!s.activo) return fallo("El contrato ya está dado de baja");

  const hoy = new Date();
  await prisma.$transaction([
    prisma.servicio.update({
      where: { idServicio },
      data: {
        activo: false,
        fechaBaja: hoy,
        suspendido: false,
        fechaSuspension: null,
      },
    }),
    prisma.pago.deleteMany({
      where: { idServicio, estado: "PENDIENTE", fechaCobro: { gt: hoy } },
    }),
  ]);
  await notificarEquipo(
    prisma,
    s.idCliente,
    `${a.session.user.name} (${a.session.user.rol}) dio de baja el contrato ${codigoContrato(idServicio)} de "${a.cliente.nombre} ${a.cliente.apellido ?? ""}".`,
    a.session.user.idUsuario,
  );
  revalidatePath(`/clientes/${s.idCliente}`);
  revalidatePath("/cobranzas");
  return listo;
}
