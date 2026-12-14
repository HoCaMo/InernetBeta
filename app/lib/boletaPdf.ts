import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";

export type DatosBoleta = {
  numero: string;
  estadoSunat: string;
  fecha: string;
  cliente: string;
  documento: string;
  concepto: string;
  periodo: string;
  base: number;
  igv: number;
  total: number;
  empresa: { nombre: string; ruc: string; direccion: string };
};

// Las fuentes estándar del PDF solo admiten Latin-1: lo demás se reemplaza.
const limpiar = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014]/g, "?");
const soles = (n: number) => `S/ ${n.toFixed(2)}`;

export async function generarPdfBoleta(d: DatosBoleta): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const gris = rgb(0.4, 0.4, 0.4);

  const texto = (t: string, x: number, y: number, size = 10, bold = false, color = rgb(0, 0, 0)) =>
    page.drawText(limpiar(t), { x, y, size, font: bold ? negrita : normal, color });
  const derecha = (t: string, xFin: number, y: number, size = 10, bold = false) => {
    const w = (bold ? negrita : normal).widthOfTextAtSize(limpiar(t), size);
    texto(t, xFin - w, y, size, bold);
  };

  // Marca de agua si no es una boleta emitida a SUNAT
  if (d.estadoSunat !== "EMITIDA") {
    page.drawText(d.estadoSunat === "SIMULADA" ? "SIMULADA" : "NO EMITIDA", {
      x: 110, y: 330, size: 80, font: negrita, color: rgb(0.88, 0.88, 0.88), rotate: degrees(35),
    });
  }

  // Cabecera: empresa a la izquierda, recuadro de la boleta a la derecha
  texto(d.empresa.nombre, 50, 780, 14, true);
  if (d.empresa.ruc) texto(`RUC ${d.empresa.ruc}`, 50, 762, 10);
  if (d.empresa.direccion) texto(d.empresa.direccion, 50, 748, 9, false, gris);

  page.drawRectangle({ x: 370, y: 730, width: 175, height: 70, borderWidth: 1, borderColor: rgb(0, 0, 0) });
  texto("BOLETA DE VENTA", 392, 778, 11, true);
  texto("ELECTRONICA", 408, 764, 11, true);
  texto(d.numero, 400, 745, 11, true);

  const aviso =
    d.estadoSunat === "EMITIDA"
      ? "Boleta de venta electrónica emitida a SUNAT"
      : d.estadoSunat === "SIMULADA"
        ? "SIMULADA: prueba sin validez ante SUNAT"
        : "Aún no emitida a SUNAT: documento interno sin validez tributaria";
  texto(aviso, 50, 705, 9, true, gris);

  // Datos del cliente
  let y = 670;
  for (const [k, v] of [
    ["Fecha de emisión", d.fecha],
    ["Cliente", d.cliente],
    ["Documento", d.documento],
    ["Periodo", d.periodo],
  ]) {
    texto(`${k}:`, 50, y, 10, true);
    texto(v, 160, y, 10);
    y -= 18;
  }

  // Detalle
  y -= 14;
  page.drawLine({ start: { x: 50, y: y + 14 }, end: { x: 545, y: y + 14 }, thickness: 1 });
  texto("Descripción", 50, y, 10, true);
  derecha("Importe", 545, y, 10, true);
  page.drawLine({ start: { x: 50, y: y - 6 }, end: { x: 545, y: y - 6 }, thickness: 0.5 });
  y -= 24;
  texto(d.concepto.length > 80 ? d.concepto.slice(0, 79) + "…" : d.concepto, 50, y, 10);
  derecha(soles(d.total), 545, y, 10);

  // Totales
  y -= 50;
  page.drawLine({ start: { x: 340, y: y + 18 }, end: { x: 545, y: y + 18 }, thickness: 0.5 });
  texto("Operación gravada", 340, y, 10);
  derecha(soles(d.base), 545, y, 10);
  y -= 16;
  texto("IGV (18%)", 340, y, 10);
  derecha(soles(d.igv), 545, y, 10);
  y -= 20;
  texto("TOTAL", 340, y, 12, true);
  derecha(soles(d.total), 545, y, 12, true);

  return pdf.save();
}   