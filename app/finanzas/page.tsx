import { redirect } from "next/navigation";
import { auth } from "@/auth";
import Shell from "@/app/components/Shell";
import { prisma } from "@/app/lib/db";
import { ambitoClientes } from "@/app/lib/cobranzas";
import { limaAhora } from "@/app/lib/estados";

const soles = (n: number) =>
  `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// Medianoche de Lima (UTC-5) como instante UTC
const inicioLima = (anio: number, mes: number, dia: number) =>
  new Date(Date.UTC(anio, mes, dia, 5, 0, 0));

export default async function FinanzasPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (session.user.rol === "TRABAJADOR") redirect("/trabajador");

  const cliente = ambitoClientes(session.user);
  const l = limaAhora();
  const hoy = inicioLima(l.getFullYear(), l.getMonth(), l.getDate());
  const mesActual = inicioLima(l.getFullYear(), l.getMonth(), 1);
  const mesAnterior = inicioLima(l.getFullYear(), l.getMonth() - 1, 1);
  const hace14 = inicioLima(l.getFullYear(), l.getMonth(), l.getDate() - 13);
  const ahora = new Date();

  const sumaCobrado = async (desde: Date, hasta?: Date) =>
    Number(
      (
        await prisma.pago.aggregate({
          where: {
            estado: "PAGADO",
            fechaPago: { gte: desde, ...(hasta ? { lt: hasta } : {}) },
            cliente,
          },
          _sum: { montoFinal: true },
        })
      )._sum.montoFinal ?? 0,
    );

  const [
    cobradoHoy,
    cobradoMes,
    cobradoMesAnt,
    porCobrar,
    vencido,
    ultimos,
    servicios,
  ] = await Promise.all([
    sumaCobrado(hoy),
    sumaCobrado(mesActual),
    sumaCobrado(mesAnterior, mesActual),
    prisma.pago.aggregate({
      where: {
        estado: { not: "PAGADO" },
        fechaVencimiento: { gte: ahora },
        cliente,
      },
      _sum: { montoFinal: true },
    }),
    prisma.pago.findMany({
      where: {
        estado: { not: "PAGADO" },
        fechaVencimiento: { lt: ahora },
        cliente,
      },
      select: { idCliente: true, montoFinal: true },
    }),
    prisma.pago.findMany({
      where: { estado: "PAGADO", fechaPago: { gte: hace14 }, cliente },
      select: { fechaPago: true, montoFinal: true },
    }),
    prisma.servicio.findMany({
      where: { cliente },
      select: { activo: true, suspendido: true },
    }),
  ]);

  const totalVencido = vencido.reduce((s, p) => s + Number(p.montoFinal), 0);
  const morosos = new Set(vencido.map((p) => p.idCliente)).size;
  const variacion =
    cobradoMesAnt > 0
      ? ((cobradoMes - cobradoMesAnt) / cobradoMesAnt) * 100
      : null;

  // Facturación diaria (últimos 14 días, hora de Lima)
  const porDia = new Map<string, { total: number; n: number }>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(l.getFullYear(), l.getMonth(), l.getDate() - i);
    porDia.set(d.toLocaleDateString("en-CA"), { total: 0, n: 0 });
  }
  for (const p of ultimos) {
    const k = p.fechaPago!.toLocaleDateString("en-CA", {
      timeZone: "America/Lima",
    });
    const e = porDia.get(k);
    if (e) {
      e.total += Number(p.montoFinal);
      e.n += 1;
    }
  }
  const dias = [...porDia.entries()];
  const maximo = Math.max(1, ...dias.map(([, v]) => v.total));

  const activos = servicios.filter((s) => s.activo && !s.suspendido).length;
  const suspendidos = servicios.filter((s) => s.activo && s.suspendido).length;
  const bajas = servicios.filter((s) => !s.activo).length;

  const tarjetas = [
    { t: "Cobrado hoy", v: soles(cobradoHoy), c: "text-emerald-400" },
    {
      t: "Cobrado este mes",
      v: soles(cobradoMes),
      c: "text-emerald-400",
      nota:
        variacion === null
          ? "Sin datos del mes anterior"
          : `${variacion >= 0 ? "+" : ""}${variacion.toFixed(0)}% vs mes anterior (${soles(cobradoMesAnt)})`,
    },
    {
      t: "Por cobrar (aún no vence)",
      v: soles(Number(porCobrar._sum.montoFinal ?? 0)),
      c: "text-amber-300",
    },
    {
      t: "Vencido",
      v: soles(totalVencido),
      c: "text-red-400",
      nota: `${morosos} cliente(s) con deuda vencida`,
    },
  ];

  return (
    <Shell nombre={session.user.name ?? ""} rol={session.user.rol}>
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
        <div className="bg-emerald-500 px-4 py-2 text-sm font-semibold uppercase tracking-wide text-white">
          Análisis financiero de facturación
        </div>

        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {tarjetas.map((t) => (
            <div
              key={t.t}
              className="rounded-lg border border-slate-800 bg-slate-950/40 p-4"
            >
              <p className="text-xs uppercase tracking-wide text-slate-500">
                {t.t}
              </p>
              <p className={`mt-1 text-2xl font-semibold ${t.c}`}>{t.v}</p>
              {t.nota && (
                <p className="mt-1 text-xs text-slate-400">{t.nota}</p>
              )}
            </div>
          ))}
        </div>

        <div className="grid gap-4 p-4 pt-0 lg:grid-cols-3">
          <section className="rounded-lg border border-slate-800 p-4 lg:col-span-2">
            <h2 className="mb-3 text-sm font-semibold text-white">
              Facturación diaria (últimos 14 días)
            </h2>
            <ul className="space-y-1.5">
              {dias.map(([k, v]) => (
                <li
                  key={k}
                  className="grid grid-cols-[5.5rem_1fr_9rem] items-center gap-3 text-xs"
                >
                  <span className="text-slate-400">
                    {k.split("-").reverse().join("/")}
                  </span>
                  <span className="h-3 rounded bg-slate-800">
                    <span
                      className="block h-3 rounded bg-emerald-500"
                      style={{ width: `${(v.total / maximo) * 100}%` }}
                    />
                  </span>
                  <span className="text-right text-slate-200">
                    {soles(v.total)}{" "}
                    <span className="text-slate-500">({v.n})</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg border border-slate-800 p-4">
            <h2 className="mb-3 text-sm font-semibold text-white">Contratos</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-400">Activos</dt>
                <dd className="text-emerald-400">{activos}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Suspendidos</dt>
                <dd className="text-amber-300">{suspendidos}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Bajas</dt>
                <dd className="text-red-400">{bajas}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2">
                <dt className="text-slate-300">Total</dt>
                <dd className="text-slate-100">{servicios.length}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </Shell>
  );
}
