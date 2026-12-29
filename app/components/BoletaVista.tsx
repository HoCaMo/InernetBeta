import Image from "next/image";
import type { DatosBoleta } from "@/app/lib/boletaPdf";

const V = "#073B27"; // verde principal
const V2 = "#00A85A"; // verde secundario
const AM = "#FFC000"; // amarillo
const soles = (n: number) => `S/ ${n.toFixed(2)}`;
const redondear = (n: number) => Math.round(n * 100) / 100;

function Fila({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <>
      <dt className="font-bold">{etiqueta}</dt>
      <dd>: {valor || "—"}</dd>
    </>
  );
}

// Misma presentación que el PDF de la boleta
export default function BoletaVista({ d }: { d: DatosBoleta }) {
  const maxH = Math.max(1, ...d.historial.map((h) => h.monto));
  const v1 = redondear(d.monto / 1.18);
  const v2 = redondear(d.descuento / 1.18);
  const aviso =
    d.estadoSunat === "EMITIDA"
      ? "Boleta de venta electrónica emitida a SUNAT"
      : d.estadoSunat === "SIMULADA"
        ? "SIMULADA: prueba sin validez ante SUNAT"
        : "Aún no emitida a SUNAT: documento interno sin validez tributaria";
  const metodos = d.empresa.metodosPago.length
    ? d.empresa.metodosPago.slice(0, 3)
    : [
        d.empresa.telefono
          ? `Consulta los medios de pago: ${d.empresa.telefono}`
          : "Consulta los medios de pago con tu asesor",
      ];

  return (
    <article
      className="relative mx-auto w-full max-w-[794px] overflow-hidden bg-white p-8 text-[#1a1a1a] shadow-lg print:max-w-none print:p-6 print:shadow-none"
      style={{ WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" }}
    >
      {d.estadoSunat !== "EMITIDA" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span
            className="select-none text-[110px] font-black"
            style={{ color: V, opacity: 0.09, transform: "rotate(-35deg)" }}
          >
            {d.estadoSunat === "SIMULADA" ? "SIMULADA" : "NO EMITIDA"}
          </span>
        </div>
      )}

      {/* Cabecera */}
      <div className="grid gap-6 sm:grid-cols-[1fr_215px]">
        <div>
          <div className="flex items-center gap-3">
            <Image
              src="/logo-rt-verde.png"
              alt="Logo"
              width={58}
              height={63}
              priority
            />
            <div>
              <p
                className="text-[28px] font-bold leading-none"
                style={{ color: V }}
              >
                {d.empresa.nombre}
              </p>
              <p className="mt-1 text-[13px]" style={{ color: V2 }}>
                Internet por fibra óptica
              </p>
            </div>
          </div>

          <p className="mt-5 text-[11px] font-bold" style={{ color: V2 }}>
            CLIENTE
          </p>
          <dl className="mt-1 grid grid-cols-[135px_1fr] gap-y-1 text-[11px]">
            <Fila etiqueta="Código de Servicio" valor={d.codigoServicio} />
            <Fila
              etiqueta={d.tipoDocumento || "Documento"}
              valor={d.numeroDocumento}
            />
            <Fila etiqueta="Nombre / Razón Social" valor={d.cliente} />
            <Fila etiqueta="Dirección" valor={d.direccion} />
            {d.representante && (
              <Fila etiqueta="Representante legal" valor={d.representante} />
            )}
          </dl>

          <p className="mt-4 text-[11px] font-bold" style={{ color: V2 }}>
            SERVICIO CONTRATADO
          </p>
          <dl className="mt-1 grid grid-cols-[135px_1fr] gap-y-1 text-[11px]">
            <Fila etiqueta="Tipo de Servicio" valor={d.tipoServicio} />
            <Fila etiqueta="Descripción del Plan" valor={d.plan} />
            <Fila etiqueta="Costo del plan + IGV" valor={soles(d.costoPlan)} />
            <Fila etiqueta="Fecha de emisión" valor={d.fechaEmision} />
            {d.fechaPago && (
              <Fila etiqueta="Fecha de pago" valor={d.fechaPago} />
            )}
          </dl>
        </div>

        <div className="space-y-3">
          <div
            className="overflow-hidden rounded-lg text-center"
            style={{ border: `1.5px solid ${V}` }}
          >
            <p className="px-2 py-2 text-[9px] font-bold leading-tight">
              BOLETA DE VENTA ELECTRÓNICA
              <br />
              <span className="text-[10px]">{d.numero}</span>
            </p>
            <div className="px-2 py-3 text-white" style={{ background: V }}>
              <p className="text-[8.5px]">
                TOTAL PAGADO {d.periodoDesde} AL {d.periodoHasta}
              </p>
              <p className="text-[26px] font-bold leading-tight">
                {soles(d.total)}
              </p>
            </div>
            <p className="px-2 py-2 text-[9px] font-bold" style={{ color: V }}>
              Último día de pago: {d.ultimoDiaPago}
            </p>
          </div>

          <div
            className="rounded-lg px-3 py-3"
            style={{ border: `1.5px solid ${V}` }}
          >
            <p
              className="text-center text-[11px] font-bold"
              style={{ color: V }}
            >
              Historial de Facturación
            </p>
            <div className="mt-3 flex h-[96px] items-end justify-around">
              {d.historial.map((h, i) => (
                <div
                  key={`${h.etiqueta}-${i}`}
                  className="flex flex-col items-center"
                >
                  <span className="text-[8px]">s/{h.monto.toFixed(2)}</span>
                  <span
                    className="mt-0.5 block w-[18px]"
                    style={{
                      height: `${Math.max(4, (h.monto / maxH) * 62)}px`,
                      background: i === d.historial.length - 1 ? V2 : V,
                    }}
                  />
                  <span className="mt-1 text-[9px] font-bold">
                    {h.etiqueta}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Resumen */}
      <p
        className="mt-6 rounded-full px-4 py-1.5 text-[12px] text-white"
        style={{ background: V }}
      >
        Resumen de la boleta {d.numero}
      </p>
      <table className="mt-4 w-full text-[11px]">
        <thead>
          <tr className="bg-[#d4d4d4] text-right font-bold">
            <th className="px-3 py-2 text-left">Descripción</th>
            <th className="px-3 py-2">Valor Venta</th>
            <th className="px-3 py-2">IGV</th>
            <th className="px-3 py-2">Importe S/</th>
          </tr>
        </thead>
        <tbody className="text-right">
          <tr>
            <td className="px-3 py-2 text-left">{d.concepto}</td>
            <td className="px-3 py-2">{v1.toFixed(2)}</td>
            <td className="px-3 py-2">{redondear(d.monto - v1).toFixed(2)}</td>
            <td className="px-3 py-2">{d.monto.toFixed(2)}</td>
          </tr>
          <tr className="text-[#d91a1a]">
            <td className="px-3 py-2 text-left">DESCUENTO / FIDELIZACIÓN</td>
            <td className="px-3 py-2">-{v2.toFixed(2)}</td>
            <td className="px-3 py-2">
              -{redondear(d.descuento - v2).toFixed(2)}
            </td>
            <td className="px-3 py-2">-{d.descuento.toFixed(2)}</td>
          </tr>
          <tr className="font-bold text-white" style={{ background: V }}>
            <td className="px-3 py-2 text-right">TOTAL FACTURACIÓN</td>
            <td className="px-3 py-2">{d.base.toFixed(2)}</td>
            <td className="px-3 py-2">{d.igv.toFixed(2)}</td>
            <td className="px-3 py-2 text-[13px]" style={{ color: AM }}>
              {d.total.toFixed(2)}
            </td>
          </tr>
        </tbody>
      </table>
      {d.deudaAnterior > 0 && (
        <p className="mt-3 text-[11px] font-bold text-[#d91a1a]">
          Deuda anterior pendiente: {soles(d.deudaAnterior)}
        </p>
      )}
      <p className="mt-2 text-[10px] text-slate-500">
        Los precios incluyen IGV (18%).
      </p>

      <p className="mt-16 text-[11px] font-bold text-slate-500">{aviso}</p>

      {/* Banner de pago */}
      <div
        className="mt-3 grid items-center gap-4 rounded-xl p-5 sm:grid-cols-[1fr_260px]"
        style={{ background: V }}
      >
        <div>
          <p
            className="text-[22px] font-bold leading-tight"
            style={{ color: AM }}
          >
            PAGA A TIEMPO
          </p>
          <p className="text-[22px] font-bold leading-tight text-white">
            Y SIGUE CONECTADO
          </p>
          <p className="mt-1 text-[11px] text-[#e6f3ec]">Gracias por tu pago</p>
        </div>
        <div className="overflow-hidden rounded-lg bg-white text-center">
          <p
            className="py-1.5 text-[11px] font-bold text-white"
            style={{ background: V2 }}
          >
            MÉTODOS DE PAGO
          </p>
          <div className="space-y-1 px-3 py-3 text-[10.5px]">
            {metodos.map((m) => (
              <p key={m}>{m}</p>
            ))}
          </div>
        </div>
      </div>

      <p
        className="mt-3 rounded-full py-1.5 text-center text-[12px] font-bold text-white"
        style={{ background: V2 }}
      >
        {d.empresa.telefono
          ? `Canales de Atención al cliente: ${d.empresa.telefono}`
          : "Gracias por confiar en nosotros"}
      </p>
      <p className="mt-2 text-center text-[9.5px] text-slate-500">
        {[d.empresa.nombre, d.empresa.ruc, d.empresa.direccion]
          .filter(Boolean)
          .join(" - ")}
      </p>
    </article>
  );
}
