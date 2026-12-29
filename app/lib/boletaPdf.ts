import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  type PDFFont,
} from "pdf-lib";
import { LOGO_VERDE_BASE64, LOGO_VERDE_RATIO } from "@/app/lib/logoBase64";

export type DatosBoleta = {
  numero: string;
  estadoSunat: string;
  periodoDesde: string; // dd/mm/aaaa
  periodoHasta: string;
  ultimoDiaPago: string; // 30-NOVIEMBRE-2026
  fechaEmision: string;
  fechaPago: string | null;
  codigoServicio: string;
  tipoDocumento: string;
  numeroDocumento: string;
  cliente: string;
  direccion: string;
  representante: string; // vacío si no aplica
  tipoServicio: string;
  plan: string;
  costoPlan: number;
  concepto: string;
  monto: number; // antes de descuento (incluye IGV)
  descuento: number;
  base: number;
  igv: number;
  total: number;
  deudaAnterior: number;
  historial: { etiqueta: string; monto: number }[]; // hasta 4 periodos, del más antiguo al actual
  empresa: {
    nombre: string;
    ruc: string;
    direccion: string;
    telefono: string;
    metodosPago: string[];
  };
};

// Las fuentes estándar del PDF solo admiten Latin-1: lo demás se reemplaza.
const limpiar = (s: string) =>
  s.replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014]/g, "?");
const soles = (n: number) => `S/ ${n.toFixed(2)}`;
const redondear = (n: number) => Math.round(n * 100) / 100;

function envolver(
  t: string,
  font: PDFFont,
  size: number,
  ancho: number,
): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const p of limpiar(t).split(/\s+/).filter(Boolean)) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (font.widthOfTextAtSize(prueba, size) <= ancho) actual = prueba;
    else {
      if (actual) lineas.push(actual);
      actual = p;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

export async function generarPdfBoleta(d: DatosBoleta): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(Buffer.from(LOGO_VERDE_BASE64, "base64"));

  const M = 40;
  const R = 555;
  const verde = rgb(7 / 255, 59 / 255, 39 / 255); // #073B27
  const verde2 = rgb(0, 168 / 255, 90 / 255); // #00A85A
  const amarillo = rgb(1, 192 / 255, 0); // #FFC000
  const blanco = rgb(1, 1, 1);
  const tinte = rgb(230 / 255, 243 / 255, 236 / 255);
  const gris = rgb(0.4, 0.4, 0.4);
  const grisClaro = rgb(0.83, 0.83, 0.83);
  const rojo = rgb(0.85, 0.1, 0.1);
  const negro = rgb(0.1, 0.1, 0.1);

  const texto = (
    t: string,
    x: number,
    y: number,
    size = 9,
    bold = false,
    color = negro,
  ) =>
    page.drawText(limpiar(t), {
      x,
      y,
      size,
      font: bold ? negrita : normal,
      color,
    });
  const ancho = (t: string, size: number, bold = false) =>
    (bold ? negrita : normal).widthOfTextAtSize(limpiar(t), size);
  const centro = (
    t: string,
    cx: number,
    y: number,
    size = 9,
    bold = false,
    color = negro,
  ) => texto(t, cx - ancho(t, size, bold) / 2, y, size, bold, color);
  const derecha = (
    t: string,
    xFin: number,
    y: number,
    size = 9,
    bold = false,
    color = negro,
  ) => texto(t, xFin - ancho(t, size, bold), y, size, bold, color);

  const rr = (
    x: number,
    yTop: number,
    w: number,
    h: number,
    r: number,
    o: {
      color?: ReturnType<typeof rgb>;
      border?: ReturnType<typeof rgb>;
      bw?: number;
    },
  ) => {
    const p = `M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${r} A ${r} ${r} 0 0 1 0 ${h - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
    page.drawSvgPath(p, {
      x,
      y: yTop,
      color: o.color,
      borderColor: o.border,
      borderWidth: o.bw ?? 1,
    });
  };

  // ---------- Logo y nombre ----------
  const lw = 58;
  const lh = lw * LOGO_VERDE_RATIO;
  page.drawImage(logo, { x: M, y: 804 - lh, width: lw, height: lh });
  texto(d.empresa.nombre, M + lw + 12, 770, 24, true, verde);
  texto("Internet por fibra óptica", M + lw + 12, 752, 11, false, verde2);

  // ---------- Recuadro superior derecho ----------
  const bx = 372;
  const bw = 183;
  centro("BOLETA DE VENTA ELECTRÓNICA", bx + bw / 2, 790, 7.5, true, negro);
  centro(d.numero, bx + bw / 2, 779, 9, true, negro);
  page.drawRectangle({ x: bx, y: 728, width: bw, height: 46, color: verde });
  centro(
    `TOTAL PAGADO ${d.periodoDesde} AL ${d.periodoHasta}`,
    bx + bw / 2,
    762,
    7.5,
    false,
    blanco,
  );
  centro(soles(d.total), bx + bw / 2, 740, 20, true, blanco);
  centro(
    `Último día de pago: ${d.ultimoDiaPago}`,
    bx + bw / 2,
    715,
    7.5,
    true,
    verde,
  );
  rr(bx, 806, bw, 98, 8, { border: verde, bw: 1.3 });

  // ---------- Historial de facturación ----------
  rr(bx, 696, bw, 118, 8, { border: verde, bw: 1.3 });
  centro("Historial de Facturación", bx + bw / 2, 681, 9, true, verde);
  const hist = d.historial.slice(-4);
  const maxH = Math.max(1, ...hist.map((h) => h.monto));
  const base = 600;
  const slot = (bw - 20) / 4;
  hist.forEach((h, i) => {
    const cx = bx + 10 + slot * i + slot / 2;
    const alto = Math.max(3, (h.monto / maxH) * 56);
    page.drawRectangle({
      x: cx - 7,
      y: base,
      width: 14,
      height: alto,
      color: i === hist.length - 1 ? verde2 : verde,
    });
    centro(`s/${h.monto.toFixed(2)}`, cx, base + alto + 4, 6.5, false, negro);
    centro(h.etiqueta, cx, base - 11, 7.5, true, negro);
  });

  // ---------- Cliente y servicio ----------
  let y = 722;
  const fila = (etiqueta: string, valor: string, maxLineas = 1) => {
    texto(etiqueta, M, y, 8, true);
    const ls = envolver(valor || "—", normal, 8, 200).slice(0, maxLineas);
    ls.forEach((l, i) =>
      texto(`${i === 0 ? ": " : "  "}${l}`, 142, y - i * 11, 8),
    );
    y -= 12.5 + (ls.length - 1) * 11;
  };
  texto("CLIENTE", M, y, 9, true, verde2);
  y -= 15;
  fila("Código de Servicio", d.codigoServicio);
  fila(d.tipoDocumento || "Documento", d.numeroDocumento);
  fila("Nombre / Razón Social", d.cliente, 2);
  fila("Dirección", d.direccion, 2);
  if (d.representante) fila("Representante legal", d.representante, 2);
  y -= 8;
  texto("SERVICIO CONTRATADO", M, y, 9, true, verde2);
  y -= 15;
  fila("Tipo de Servicio", d.tipoServicio);
  fila("Descripción del Plan", d.plan, 2);
  fila("Costo del plan + IGV", soles(d.costoPlan));
  fila("Fecha de emisión", d.fechaEmision);
  if (d.fechaPago) fila("Fecha de pago", d.fechaPago);

  // ---------- Resumen ----------
  const rb = 528;
  rr(M, rb, R - M, 22, 11, { color: verde, border: verde, bw: 0.1 });
  texto(`Resumen de la boleta ${d.numero}`, M + 14, rb - 15, 10, false, blanco);

  page.drawRectangle({
    x: M,
    y: rb - 58,
    width: R - M,
    height: 26,
    color: grisClaro,
  });
  texto("Descripción", M + 12, rb - 49, 8.5, true);
  derecha("Valor Venta", 400, rb - 49, 8.5, true);
  derecha("IGV", 470, rb - 49, 8.5, true);
  derecha("Importe S/", R - 10, rb - 49, 8.5, true);

  const valor = (n: number) => redondear(n / 1.18);
  let yf = rb - 58;
  const lineasConcepto = envolver(d.concepto, normal, 9, 290).slice(0, 2);
  yf -= 16;
  lineasConcepto.forEach((l, i) => texto(l, M + 12, yf - i * 11, 9));
  const v1 = valor(d.monto);
  derecha(v1.toFixed(2), 400, yf, 9);
  derecha(redondear(d.monto - v1).toFixed(2), 470, yf, 9);
  derecha(d.monto.toFixed(2), R - 10, yf, 9);
  yf -= 11 * lineasConcepto.length + 8;

  const v2 = valor(d.descuento);
  texto("DESCUENTO / FIDELIZACIÓN", M + 12, yf, 9, false, rojo);
  derecha(`-${v2.toFixed(2)}`, 400, yf, 9, false, rojo);
  derecha(
    `-${redondear(d.descuento - v2).toFixed(2)}`,
    470,
    yf,
    9,
    false,
    rojo,
  );
  derecha(`-${d.descuento.toFixed(2)}`, R - 10, yf, 9, false, rojo);
  yf -= 12;

  page.drawRectangle({
    x: M,
    y: yf - 22,
    width: R - M,
    height: 22,
    color: verde,
  });
  derecha("TOTAL FACTURACIÓN", 330, yf - 15, 9, true, blanco);
  derecha(d.base.toFixed(2), 400, yf - 15, 9, true, blanco);
  derecha(d.igv.toFixed(2), 470, yf - 15, 9, true, blanco);
  derecha(d.total.toFixed(2), R - 10, yf - 15, 10, true, amarillo);
  yf -= 38;

  if (d.deudaAnterior > 0) {
    texto(
      `Deuda anterior pendiente: ${soles(d.deudaAnterior)}`,
      M,
      yf,
      8.5,
      true,
      rojo,
    );
    yf -= 14;
  }
  texto("Los precios incluyen IGV (18%).", M, yf, 8, false, gris);

  // ---------- Aviso del estado ----------
  const aviso =
    d.estadoSunat === "EMITIDA"
      ? "Boleta de venta electrónica emitida a SUNAT"
      : d.estadoSunat === "SIMULADA"
        ? "SIMULADA: prueba sin validez ante SUNAT"
        : "Aún no emitida a SUNAT: documento interno sin validez tributaria";
  texto(aviso, M, 184, 8.5, true, gris);

  // ---------- Banner de pago ----------
  rr(M, 172, R - M, 84, 10, { color: verde, border: verde, bw: 0.1 });
  texto("PAGA A TIEMPO", M + 20, 135, 17, true, amarillo);
  texto("Y SIGUE CONECTADO", M + 20, 114, 17, true, blanco);
  texto("Gracias por tu pago", M + 20, 96, 9, false, tinte);
  rr(320, 162, 225, 64, 8, { color: blanco, border: blanco, bw: 0.1 });
  page.drawRectangle({
    x: 320,
    y: 162 - 64 + 46,
    width: 225,
    height: 18,
    color: verde2,
  });
  centro("MÉTODOS DE PAGO", 432.5, 162 - 64 + 51, 8.5, true, blanco);
  const metodos = d.empresa.metodosPago.length
    ? d.empresa.metodosPago.slice(0, 3)
    : [
        d.empresa.telefono
          ? `Consulta los medios de pago: ${d.empresa.telefono}`
          : "Consulta los medios de pago con tu asesor",
      ];
  metodos.forEach((m, i) =>
    centro(m, 432.5, 162 - 64 + 33 - i * 11, 8, false, negro),
  );

  // ---------- Pie ----------
  rr(M, 80, R - M, 22, 11, { color: verde2, border: verde2, bw: 0.1 });
  centro(
    d.empresa.telefono
      ? `Canales de Atención al cliente: ${d.empresa.telefono}`
      : "Gracias por confiar en nosotros",
    (M + R) / 2,
    66,
    9.5,
    true,
    blanco,
  );
  const pie = [
    d.empresa.nombre,
    d.empresa.ruc && d.empresa.ruc,
    d.empresa.direccion,
  ]
    .filter(Boolean)
    .join(" - ");
  centro(pie, (M + R) / 2, 44, 7.5, false, gris);

  // Marca de agua si no es una boleta emitida a SUNAT
  if (d.estadoSunat !== "EMITIDA") {
    page.drawText(d.estadoSunat === "SIMULADA" ? "SIMULADA" : "NO EMITIDA", {
      x: 110,
      y: 330,
      size: 80,
      font: negrita,
      color: verde,
      opacity: 0.1,
      rotate: degrees(35),
    });
  }

  return pdf.save();
}
