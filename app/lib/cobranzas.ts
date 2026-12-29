import type { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/db";
import {
  codigoContrato,
  estadoCliente,
  type EstadoServicio,
} from "@/app/lib/estados";

type Usuario = { rol: string; idUsuario: number };

export function ambitoClientes(u: Usuario): Prisma.ClienteWhereInput {
  return u.rol === "JEFE"
    ? {}
    : u.rol === "ADMINISTRADOR"
      ? { asignadoA: { idSupervisor: u.idUsuario } }
      : { idAsignadoA: u.idUsuario };
}

export type Fila = {
  idCliente: number;
  nombre: string;
  documento: string;
  tipoDocumento: string;
  numeroDocumento: string;
  contratos: string[];
  planes: string;
  cobrador: string;
  trabajador: string;
  estado: EstadoServicio;
  concepto: string;
  fechaVence: Date | null;
  prorrogado: boolean;
  vencidos: number;
  diasRetraso: number;
  adeuda: number;
  pendientes: number;
  recibos: {
    contrato: string;
    periodo: string;
    concepto: string;
    fechaEmision: Date;
    fechaVencimiento: Date;
    estado: string;
    monto: number;
  }[];
};

export type Chips = {
  conDeuda: number;
  alDia: number;
  m1: number;
  m2: number;
  m3: number;
  susp: number;
  bajas: number;
};

export const MORAS = ["", "0", "1", "2", "3", "susp", "baja"] as const;

// Clientes aceptados dentro del ámbito del usuario, con su deuda; contadores y filtro por categoría
export async function consultarCobranzas(
  u: Usuario,
  opts: { q?: string; mora?: string },
): Promise<{ chips: Chips; filas: Fila[]; truncado: boolean }> {
  const LIMITE = 2000;
  const clientes = await prisma.cliente.findMany({
    where: { AND: [ambitoClientes(u), { estadoAprobacion: "ACEPTADO" }] },
    include: {
      documentos: true,
      asignadoA: { select: { nombre: true } },
      servicios: {
        orderBy: { idServicio: "asc" },
        select: {
          idServicio: true,
          planNombre: true,
          activo: true,
          suspendido: true,
          cobrador: { select: { nombre: true } },
        },
      },
      pagos: {
        where: { estado: { not: "PAGADO" } },
        orderBy: { fechaVencimiento: "asc" },
      },
    },
    orderBy: { nombre: "asc" },
    take: LIMITE,
  });

  const ahora = Date.now();
  const todas: Fila[] = clientes.map((c) => {
    const vencidosL = c.pagos.filter(
      (p) => p.fechaVencimiento.getTime() < ahora,
    );
    const primero = c.pagos[0];
    const doc = c.documentos[0];
    return {
      idCliente: c.idCliente,
      nombre: `${c.nombre} ${c.apellido ?? ""}`.trim(),
      documento: doc ? `${doc.tipoDocumento} ${doc.numeroDocumento}` : "",
      tipoDocumento: doc?.tipoDocumento ?? "",
      numeroDocumento: doc?.numeroDocumento ?? "",
      contratos: c.servicios.map((s) => codigoContrato(s.idServicio)),
      planes: c.servicios.map((s) => s.planNombre ?? "—").join(" + "),
      cobrador: [
        ...new Set(
          c.servicios
            .map((s) => s.cobrador?.nombre)
            .filter((n): n is string => !!n),
        ),
      ].join(", "),
      trabajador: c.asignadoA?.nombre ?? "",
      estado: estadoCliente(c.servicios),
      concepto: primero?.concepto ?? "",
      fechaVence: primero?.fechaVencimiento ?? null,
      prorrogado: !!primero?.prorrogado,
      vencidos: vencidosL.length,
      diasRetraso: vencidosL[0]
        ? Math.floor(
            (ahora - vencidosL[0].fechaVencimiento.getTime()) / 86_400_000,
          )
        : 0,
      adeuda: c.pagos.reduce((s, p) => s + Number(p.montoFinal), 0),
      pendientes: c.pagos.length,
      recibos: c.pagos.map((p) => ({
        contrato: p.idServicio ? codigoContrato(p.idServicio) : "",
        periodo: p.periodo,
        concepto: p.concepto,
        fechaEmision: p.fechaEmision,
        fechaVencimiento: p.fechaVencimiento,
        estado: p.estado,
        monto: Number(p.montoFinal),
      })),
    };
  });

  const serviciosTotales = clientes.flatMap((c) => c.servicios);
  const chips: Chips = {
    conDeuda: todas.filter((f) => f.vencidos > 0 || f.estado === "SUSPENDIDO")
      .length,
    alDia: todas.filter((f) => f.vencidos === 0).length,
    m1: todas.filter((f) => f.vencidos === 1).length,
    m2: todas.filter((f) => f.vencidos === 2).length,
    m3: todas.filter((f) => f.vencidos >= 3).length,
    susp: serviciosTotales.filter((s) => s.activo && s.suspendido).length,
    bajas: serviciosTotales.filter((s) => !s.activo).length,
  };

  const mora = opts.mora ?? "";
  const q = (opts.q ?? "").trim().toLowerCase();
  const porSusp = new Set(
    clientes
      .filter((c) => c.servicios.some((s) => s.activo && s.suspendido))
      .map((c) => c.idCliente),
  );
  const porBaja = new Set(
    clientes
      .filter((c) => c.servicios.some((s) => !s.activo))
      .map((c) => c.idCliente),
  );

  let filas = todas.filter((f) => {
    if (q && !`${f.nombre} ${f.documento}`.toLowerCase().includes(q))
      return false;
    switch (mora) {
      case "0":
        return f.vencidos === 0;
      case "1":
        return f.vencidos === 1;
      case "2":
        return f.vencidos === 2;
      case "3":
        return f.vencidos >= 3;
      case "susp":
        return porSusp.has(f.idCliente);
      case "baja":
        return porBaja.has(f.idCliente);
      default:
        return f.vencidos > 0 || f.estado === "SUSPENDIDO";
    }
  });
  if (mora === "" || mora === "1" || mora === "2" || mora === "3") {
    filas = [...filas].sort((a, b) => b.diasRetraso - a.diasRetraso);
  }
  return {
    chips,
    filas: filas.slice(0, 300),
    truncado: clientes.length >= LIMITE,
  };
}

export function textoRetraso(
  f: Pick<Fila, "diasRetraso" | "vencidos">,
): string | null {
  if (f.vencidos === 0 || f.diasRetraso <= 0) return null;
  if (f.diasRetraso < 30) return `${f.diasRetraso} días`;
  const m = Math.floor(f.diasRetraso / 30);
  return `${m} ${m === 1 ? "mes" : "meses"}`;
}
