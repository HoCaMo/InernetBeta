import ExcelJS from "exceljs";
import { auth } from "@/auth";
import { consultarCobranzas, textoRetraso } from "@/app/lib/cobranzas";

const fecha = (d: Date) =>
  d.toLocaleDateString("en-GB", { timeZone: "America/Lima" }); // dd/mm/aaaa

function encabezado(ws: ExcelJS.Worksheet) {
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF073B27" },
  };
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session) return new Response("No autorizado", { status: 401 });
  if (session.user.rol !== "JEFE" && session.user.rol !== "ADMINISTRADOR") {
    return new Response("No autorizado", { status: 403 });
  }

  const url = new URL(req.url);
  const { filas } = await consultarCobranzas(session.user, {
    q: url.searchParams.get("q") ?? "",
    mora: url.searchParams.get("mora") ?? "",
  });

  const wb = new ExcelJS.Workbook();

  // Hoja 1: un cliente por fila
  const ws = wb.addWorksheet("Cobranzas");
  ws.columns = [
    { header: "Cliente", key: "nombre", width: 34 },
    { header: "Tipo de documento", key: "tipoDoc", width: 18 },
    { header: "N.º de documento", key: "numDoc", width: 18 },
    { header: "Contratos", key: "contratos", width: 22 },
    { header: "Planes", key: "planes", width: 28 },
    { header: "Estado", key: "estado", width: 14 },
    { header: "Trabajador", key: "trabajador", width: 24 },
    { header: "Cobrador", key: "cobrador", width: 24 },
    { header: "Periodos pendientes", key: "periodos", width: 22 },
    { header: "Fechas de pago (vencimientos)", key: "fechas", width: 32 },
    { header: "Vence (el más antiguo)", key: "vence", width: 20 },
    { header: "Recibos vencidos", key: "vencidos", width: 16 },
    { header: "Retraso", key: "retraso", width: 14 },
    { header: "Adeuda (S/)", key: "adeuda", width: 14 },
  ];
  encabezado(ws);
  for (const f of filas) {
    ws.addRow({
      nombre: f.nombre,
      tipoDoc: f.tipoDocumento,
      numDoc: f.numeroDocumento,
      contratos: f.contratos.join(", "),
      planes: f.planes,
      estado: f.estado,
      trabajador: f.trabajador,
      cobrador: f.cobrador,
      periodos: f.recibos.map((r) => r.periodo).join(", "),
      fechas: f.recibos.map((r) => fecha(r.fechaVencimiento)).join(", "),
      vence: f.fechaVence ? fecha(f.fechaVence) : "",
      vencidos: f.vencidos,
      retraso: textoRetraso(f) ?? "Al día",
      adeuda: Number(f.adeuda.toFixed(2)),
    });
  }
  ws.getColumn("adeuda").numFmt = "#,##0.00";

  // Hoja 2: un recibo pendiente por fila, con sus fechas
  const wr = wb.addWorksheet("Recibos pendientes");
  wr.columns = [
    { header: "Cliente", key: "nombre", width: 34 },
    { header: "Tipo de documento", key: "tipoDoc", width: 18 },
    { header: "N.º de documento", key: "numDoc", width: 18 },
    { header: "Contrato", key: "contrato", width: 12 },
    { header: "Periodo", key: "periodo", width: 10 },
    { header: "Concepto", key: "concepto", width: 48 },
    { header: "Fecha de emisión", key: "emision", width: 16 },
    { header: "Fecha límite de pago", key: "vence", width: 20 },
    { header: "Estado del recibo", key: "estado", width: 16 },
    { header: "Monto (S/)", key: "monto", width: 14 },
  ];
  encabezado(wr);
  for (const f of filas) {
    for (const r of f.recibos) {
      wr.addRow({
        nombre: f.nombre,
        tipoDoc: f.tipoDocumento,
        numDoc: f.numeroDocumento,
        contrato: r.contrato,
        periodo: r.periodo,
        concepto: r.concepto,
        emision: fecha(r.fechaEmision),
        vence: fecha(r.fechaVencimiento),
        estado: r.estado,
        monto: Number(r.monto.toFixed(2)),
      });
    }
  }
  wr.getColumn("monto").numFmt = "#,##0.00";

  const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  return new Response(buf, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="cobranzas.xlsx"',
    },
  });
}
