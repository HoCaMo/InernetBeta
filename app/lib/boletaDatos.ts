import { prisma } from "@/app/lib/db";
import { ambitoClientes } from "@/app/lib/cobranzas";
import { codigoContrato } from "@/app/lib/estados";
import { nombreMes } from "@/app/lib/facturacion";
import type { DatosBoleta } from "@/app/lib/boletaPdf";

type Usuario = { rol: string; idUsuario: number };

const fecha = (d: Date) =>
  d.toLocaleDateString("en-GB", { timeZone: "America/Lima" }); // dd/mm/aaaa
const MESES_CORTOS = [
  "Ene.",
  "Feb.",
  "Mar.",
  "Abr.",
  "May.",
  "Jun.",
  "Jul.",
  "Ago.",
  "Set.",
  "Oct.",
  "Nov.",
  "Dic.",
];
const dos = (n: number) => String(n).padStart(2, "0");

export type BoletaCargada = {
  datos: DatosBoleta;
  idBoleta: number;
  idCliente: number;
  estadoSunat: string;
  errorSunat: string | null;
};

// Genera la boleta de un recibo pagado que aún no la tenga. SOLO jefe y administrador
// (el trabajador únicamente ve boletas ya existentes).
export async function asegurarBoleta(idPago: number, u: Usuario) {
  if (u.rol === "TRABAJADOR") return;
  const p = await prisma.pago.findFirst({
    where: {
      idPago,
      estado: "PAGADO",
      boleta: { is: null },
      cliente: ambitoClientes(u),
    },
    select: { montoFinal: true },
  });
  if (!p) return;
  const total = Number(p.montoFinal);
  const base = Math.round((total / 1.18) * 100) / 100;
  await prisma.boleta.upsert({
    where: { idPago },
    update: {},
    create: {
      idPago,
      base,
      igv: Math.round((total - base) * 100) / 100,
      total,
    },
  });
}

// Datos de la boleta, ya listos para el PDF y la vista web (solo lectura)
export async function cargarBoleta(
  idPago: number,
  u: Usuario,
): Promise<BoletaCargada | "no_encontrado" | "sin_boleta"> {
  const pago = await prisma.pago.findFirst({
    where: { idPago, cliente: ambitoClientes(u) },
    select: { idPago: true },
  });
  if (!pago) return "no_encontrado";

  const b = await prisma.boleta.findUnique({
    where: { idPago },
    include: {
      pago: { include: { cliente: { include: { documentos: true } } } },
    },
  });
  if (!b) return "sin_boleta";

  const p = b.pago;
  const c = p.cliente;
  const doc = c.documentos[0];
  const esRuc = doc?.tipoDocumento === "RUC";
  const numero = b.numeroSunat
    ? `${b.serieSunat}-${b.numeroSunat}`
    : `${b.serie}-${String(b.idBoleta).padStart(8, "0")}`;

  // Periodo que cubre el recibo: del 1 al último día del mes
  const [anio, mes] = p.periodo.split("-").map(Number);
  const mesValido = Number.isInteger(anio) && mes >= 1 && mes <= 12;
  const periodoDesde = mesValido ? `01/${dos(mes)}/${anio}` : p.periodo;
  const periodoHasta = mesValido
    ? `${dos(new Date(anio, mes, 0).getDate())}/${dos(mes)}/${anio}`
    : p.periodo;

  // Último día de pago: 30-NOVIEMBRE-2026
  const [dv, mv, av] = fecha(p.fechaVencimiento).split("/");
  const ultimoDiaPago = `${dv}-${nombreMes(Number(mv) - 1).toUpperCase()}-${av}`;

  const servicio = p.idServicio
    ? await prisma.servicio.findUnique({
        where: { idServicio: p.idServicio },
        select: { planNombre: true, precioMensual: true },
      })
    : null;

  // Historial: hasta 4 periodos del mismo plan, hasta el de esta boleta
  const previos = p.idServicio
    ? await prisma.pago.findMany({
        where: { idServicio: p.idServicio, periodo: { lte: p.periodo } },
        orderBy: { periodo: "desc" },
        take: 4,
        select: { periodo: true, montoFinal: true },
      })
    : [];
  const historial = previos.length
    ? previos
        .reverse()
        .map((h) => ({
          etiqueta:
            MESES_CORTOS[Number(h.periodo.slice(5, 7)) - 1] ?? h.periodo,
          monto: Number(h.montoFinal),
        }))
    : [
        {
          etiqueta: mesValido ? MESES_CORTOS[mes - 1] : p.periodo,
          monto: Number(b.total),
        },
      ];

  const deuda = await prisma.pago.aggregate({
    where: {
      idCliente: c.idCliente,
      estado: { not: "PAGADO" },
      periodo: { lt: p.periodo },
    },
    _sum: { montoFinal: true },
  });

  const datos: DatosBoleta = {
    numero,
    estadoSunat: b.estadoSunat,
    periodoDesde,
    periodoHasta,
    ultimoDiaPago,
    fechaEmision: fecha(p.fechaEmision),
    fechaPago: p.fechaPago ? fecha(p.fechaPago) : null,
    codigoServicio: p.idServicio
      ? codigoContrato(p.idServicio)
      : `CLI-${String(c.idCliente).padStart(4, "0")}`,
    tipoDocumento: doc?.tipoDocumento ?? "Documento",
    numeroDocumento: doc?.numeroDocumento ?? "—",
    // Clientes con RUC: razón social y dirección fiscal (si no las tienen, nombre y dirección de instalación)
    cliente:
      esRuc && c.razonSocial
        ? c.razonSocial
        : `${c.nombre} ${c.apellido ?? ""}`.trim(),
    direccion:
      esRuc && c.direccionFiscal ? c.direccionFiscal : (c.direccion ?? ""),
    representante: esRuc ? (c.representanteLegal ?? "") : "",
    tipoServicio: `INTERNET FIBRA ÓPTICA (${c.usoServicio ?? "HOGAR"})`,
    plan: servicio?.planNombre ?? "Plan de internet",
    costoPlan: Number(servicio?.precioMensual ?? b.total),
    concepto: p.concepto,
    monto: Number(p.monto),
    descuento: Number(p.descuento ?? 0),
    base: Number(b.base),
    igv: Number(b.igv),
    total: Number(b.total),
    deudaAnterior: Number(deuda._sum.montoFinal ?? 0),
    historial,
    empresa: {
      nombre: process.env.EMPRESA_NOMBRE || "Empresa",
      ruc: process.env.EMPRESA_RUC || "",
      direccion: process.env.EMPRESA_DIRECCION || "",
      telefono: process.env.EMPRESA_TELEFONO || "",
      metodosPago: (process.env.EMPRESA_METODOS_PAGO ?? "")
        .split("|")
        .map((m) => m.trim())
        .filter(Boolean),
    },
  };
  return {
    datos,
    idBoleta: b.idBoleta,
    idCliente: c.idCliente,
    estadoSunat: b.estadoSunat,
    errorSunat: b.errorSunat,
  };
}
