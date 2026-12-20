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
  mesTexto: string; // "Enero 2027"
  fechaEmision: string;
  fechaVencimiento: string;
  fechaPago: string | null;
  cliente: string;
  documento: string;
  direccion: string;
  idCliente: number;
  plan: string;
  concepto: string;
  monto: number; // antes de descuento
  descuento: number;
  base: number;
  igv: number;
  total: number;
  deudaAnterior: number;
  empresa: { nombre: string; ruc: string; direccion: string; telefono: string };
};

// Las fuentes estándar del PDF solo admiten Latin-1: lo demás se reemplaza.
const limpiar = (s: string) =>
  s.replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014]/g, "?");
const soles = (n: number) => `S/ ${n.toFixed(2)}`;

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
  const tinte2 = rgb(190 / 255, 225 / 255, 205 / 255);
  const borde = rgb(0.8, 0.87, 0.83);
  const gris = rgb(0.4, 0.4, 0.4);
  const texto0 = rgb(0.1, 0.1, 0.1);

  const texto = (
    t: string,
    x: number,
    y: number,
    size = 10,
    bold = false,
    color = texto0,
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
    size = 10,
    bold = false,
    color = texto0,
  ) => texto(t, cx - ancho(t, size, bold) / 2, y, size, bold, color);
  const derecha = (
    t: string,
    xFin: number,
    y: number,
    size = 10,
    bold = false,
    color = texto0,
  ) => texto(t, xFin - ancho(t, size, bold), y, size, bold, color);

  // Rectángulo redondeado (yTop = borde superior)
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

  // ---------- Cabecera ----------
  const lw = 46;
  const lh = lw * LOGO_VERDE_RATIO;
  page.drawImage(logo, { x: M, y: 806 - lh, width: lw, height: lh });
  texto(d.empresa.nombre, M + lw + 10, 782, 13, true, verde);
  texto(`Boleta ${d.mesTexto}`, M, 730, 24, false, verde2);
  texto(`N.º de boleta: ${d.numero}`, M, 710, 10, false, verde2);

  let y = 688;
  texto(d.cliente, M, y, 11, true);
  y -= 15;
  texto(d.documento, M, y, 10);
  for (const l of envolver(d.direccion || "—", normal, 10, 300).slice(0, 2)) {
    y -= 15;
    texto(l, M, y, 10);
  }
  y -= 15;
  texto(`Plan: ${d.plan}`, M, y, 10);

  // ---------- Recuadro de total (derecha) ----------
  const bx = 365;
  const bw = 190;
  rr(bx, 806, bw, 86, 14, { color: verde, border: verde, bw: 0.1 });
  page.drawRectangle({
    x: bx,
    y: 806 - 86,
    width: bw,
    height: 20,
    color: verde,
  });
  centro("Total pagado del mes", bx + bw / 2, 784, 11, false, blanco);
  centro(soles(d.total), bx + bw / 2, 752, 28, true, blanco);
  centro(
    `Último día de pago: ${d.fechaVencimiento}`,
    bx + bw / 2,
    728,
    9.5,
    false,
    amarillo,
  );
  page.drawRectangle({
    x: bx,
    y: 720 - 22,
    width: bw,
    height: 22,
    color: tinte,
  });
  centro(`Cód. de cliente: ${d.idCliente}`, bx + bw / 2, 705, 10, false, verde);
  centro(
    `Deuda anterior: ${soles(d.deudaAnterior)}`,
    bx + bw / 2,
    682,
    10,
    false,
    texto0,
  );
  rr(bx, 806, bw, 134, 14, { border: verde, bw: 1.2 });

  // ---------- Tarjetas: ciclo y mensaje ----------
  const ct = 604;
  const ch = 92;
  rr(M, ct, 270, ch, 12, { color: tinte, border: tinte, bw: 0.1 });
  centro(
    `Ciclo de facturación - ${d.mesTexto}`,
    M + 135,
    ct - 20,
    10.5,
    false,
    verde,
  );
  const puntos = [
    { x: M + 55, fecha: d.fechaEmision, l1: "Fecha de", l2: "emisión" },
    { x: M + 135, fecha: d.fechaVencimiento, l1: "Último día", l2: "de pago" },
    ...(d.fechaPago
      ? [{ x: M + 215, fecha: d.fechaPago, l1: "Fecha de", l2: "pago" }]
      : []),
  ];
  page.drawRectangle({
    x: M + 20,
    y: ct - 56,
    width: 230,
    height: 6,
    color: tinte2,
  });
  for (const p of puntos) {
    centro(p.fecha, p.x, ct - 42, 8.5, false, texto0);
    page.drawCircle({ x: p.x, y: ct - 53, size: 5, color: verde2 });
    centro(p.l1, p.x, ct - 70, 9, false, texto0);
    centro(p.l2, p.x, ct - 81, 9, false, texto0);
  }

  rr(320, ct, 235, ch, 12, { color: tinte, border: tinte, bw: 0.1 });
  centro("Gracias por tu pago", 437.5, ct - 22, 11, true, verde);
  let ym = ct - 40;
  const mensaje = [
    "Tu pago fue registrado.",
    "Paga a tiempo tu recibo y mantente siempre conectado.",
    ...(d.empresa.telefono
      ? [`Atención al cliente: ${d.empresa.telefono}`]
      : []),
  ];
  for (const m of mensaje) {
    for (const l of envolver(m, normal, 9.5, 205)) {
      centro(l, 437.5, ym, 9.5, false, texto0);
      ym -= 12;
    }
  }

  // ---------- Resumen ----------
  page.drawRectangle({
    x: M,
    y: 474 - 22,
    width: R - M,
    height: 22,
    borderColor: verde2,
    borderWidth: 0.8,
    borderDashArray: [3, 3],
  });
  centro(
    `Resumen de Boleta - N.º ${d.numero}`,
    (M + R) / 2,
    463,
    11,
    false,
    texto0,
  );

  // Fila del plan
  const pt = 444;
  rr(M, pt, R - M, 48, 4, { color: blanco, border: borde, bw: 0.8 });
  page.drawCircle({ x: M + 16, y: pt - 16, size: 6, color: amarillo });
  texto(`Plan ${d.plan}`, M + 30, pt - 20, 11, false, texto0);
  derecha(soles(d.monto), R - 12, pt - 20, 11, true);
  for (const [i, l] of envolver(d.concepto, normal, 8.5, 380)
    .slice(0, 2)
    .entries()) {
    texto(l, M + 30, pt - 33 - i * 10, 8.5, false, gris);
  }

  // Subtotal / IGV / Total afecto
  texto("Los precios incluyen IGV (18%).", M, 378, 8.5, false, gris);
  const pill = (
    yTop: number,
    etiqueta: string,
    valor: string,
    solido = false,
  ) => {
    rr(330, yTop, 225, 24, 12, {
      color: solido ? verde2 : tinte,
      border: solido ? verde2 : tinte,
      bw: 0.1,
    });
    derecha(etiqueta, 450, yTop - 16, 10.5, solido, solido ? blanco : texto0);
    derecha(valor, R - 14, yTop - 16, 10.5, solido, solido ? blanco : texto0);
  };
  pill(396, "Subtotal", soles(d.base));
  pill(364, "IGV (18%)", soles(d.igv));
  pill(332, "Total afecto", soles(d.total), true);

  // Descuento y deuda
  const fila = (yTop: number, etiqueta: string, valor: string) => {
    rr(M, yTop, R - M, 28, 4, { color: blanco, border: borde, bw: 0.8 });
    texto(etiqueta, M + 14, yTop - 18, 10, false, texto0);
    derecha(valor, R - 12, yTop - 18, 11, false, texto0);
  };
  fila(292, "Descuento aplicado (ya incluido en el total)", soles(d.descuento));
  fila(256, "Deuda anterior", soles(d.deudaAnterior));

  // Total pagado
  rr(300, 208, 255, 34, 8, { color: verde, border: verde, bw: 0.1 });
  texto("Total pagado", 316, 186, 13, false, blanco);
  derecha(soles(d.total), R - 16, 186, 15, true, amarillo);

  // ---------- Pie ----------
  const aviso =
    d.estadoSunat === "EMITIDA"
      ? "Boleta de venta electrónica emitida a SUNAT"
      : d.estadoSunat === "SIMULADA"
        ? "SIMULADA: prueba sin validez ante SUNAT"
        : "Aún no emitida a SUNAT: documento interno sin validez tributaria";
  texto(aviso, M, 110, 9, true, gris);
  page.drawLine({
    start: { x: M, y: 66 },
    end: { x: R, y: 66 },
    thickness: 0.5,
    color: borde,
  });
  const pie = [
    d.empresa.nombre,
    d.empresa.ruc && `RUC ${d.empresa.ruc}`,
    d.empresa.direccion,
  ]
    .filter(Boolean)
    .join("  |  ");
  texto(pie, M, 52, 7.5, false, gris);
  derecha("Página 1/1", R, 52, 7.5, false, gris);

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
