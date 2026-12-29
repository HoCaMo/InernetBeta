import ExcelJS from "exceljs";
import { auth } from "@/auth";
import { listarClientes } from "@/app/lib/clientes";
import { codigoContrato } from "@/app/lib/estados";

export async function GET(req: Request) {
  const session = await auth();
  if (!session) return new Response("No autorizado", { status: 401 });
  if (session.user.rol !== "JEFE" && session.user.rol !== "ADMINISTRADOR") {
    return new Response("No autorizado", { status: 403 });
  }

  const estado = new URL(req.url).searchParams.get("estado") ?? "";
  const { clientes } = await listarClientes(session.user, estado);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Clientes");
  ws.columns = [
    { header: "Cliente", key: "nombre", width: 34 },
    { header: "Tipo de documento", key: "tipoDoc", width: 18 },
    { header: "N.º de documento", key: "numDoc", width: 18 },
    { header: "Teléfono", key: "telefono", width: 16 },
    { header: "Dirección", key: "direccion", width: 40 },
    { header: "Contratos", key: "contratos", width: 24 },
    { header: "Planes", key: "planes", width: 30 },
    { header: "Estado", key: "estado", width: 14 },
    { header: "Trabajador", key: "trabajador", width: 24 },
    { header: "Administrador", key: "administrador", width: 24 },
    { header: "Aprobación", key: "aprobacion", width: 14 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF073B27" },
  };

  for (const c of clientes) {
    const doc = c.documentos[0];
    ws.addRow({
      nombre: `${c.nombre} ${c.apellido ?? ""}`.trim(),
      tipoDoc: doc?.tipoDocumento ?? "",
      numDoc: doc?.numeroDocumento ?? "",
      telefono: c.telefonos[0]?.numero ?? "",
      direccion: c.direccion ?? "",
      contratos: c.servicios
        .map((s) => codigoContrato(s.idServicio))
        .join(", "),
      planes: c.servicios.map((s) => s.planNombre ?? "—").join(" + "),
      estado: c.estadoContrato,
      trabajador: c.asignadoA?.nombre ?? "",
      administrador: c.asignadoA?.supervisor?.nombre ?? "",
      aprobacion: c.estadoAprobacion,
    });
  }

  const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
  return new Response(buf, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="clientes.xlsx"',
    },
  });
}
