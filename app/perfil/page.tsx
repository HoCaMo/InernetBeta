import { auth } from "@/auth";
import { prisma } from "@/app/lib/db";
import { redirect } from "next/navigation";
import Shell from "@/app/components/Shell";
import LogoutButton from "@/app/components/LogoutButton";
import Link from "next/link";
import CambiarPasswordForm from "./CambiarPasswordForm";
import BorrarNotificaciones from "./BorrarNotificaciones";
import { inicioMesActual } from "./notificaciones";

const ROL: Record<string, string> = {
  JEFE: "Jefe",
  ADMINISTRADOR: "Administrador",
  TRABAJADOR: "Trabajador",
};

const TABS = [
  { id: "password", label: "Contraseña" },
  { id: "notificaciones", label: "Notificaciones" },
  { id: "borrar", label: "Borrar notificaciones" },
];

export default async function PerfilPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const sp = await searchParams;
  const tab = TABS.some((t) => t.id === sp.tab) ? sp.tab! : "password";
  const session = await auth();
  if (!session) redirect("/login");

  const inicioMes = await inicioMesActual();
  const mesNombre = new Date().toLocaleDateString("es-PE", {
    month: "long",
    year: "numeric",
    timeZone: "America/Lima",
  });
  const [usuario, notificaciones, antiguas, delMes] = await Promise.all([
    prisma.usuario.findUnique({
      where: { idUsuario: session.user.idUsuario },
      select: {
        nombre: true,
        correo: true,
        telefono: true,
        tipoDocumento: true,
        numeroDocumento: true,
        idSupervisor: true,
      },
    }),
    prisma.notificacion.findMany({
      where: { idUsuarioDestino: session.user.idUsuario },
      orderBy: { fecha: "desc" },
      take: 50,
    }),
    prisma.notificacion.count({
      where: {
        idUsuarioDestino: session.user.idUsuario,
        fecha: { lt: inicioMes },
      },
    }),
    prisma.notificacion.count({
      where: {
        idUsuarioDestino: session.user.idUsuario,
        fecha: { gte: inicioMes },
      },
    }),
  ]);
  const supervisor = usuario?.idSupervisor
    ? await prisma.usuario.findUnique({
        where: { idUsuario: usuario.idSupervisor },
        select: { nombre: true },
      })
    : null;

  const nombre = usuario?.nombre ?? session.user.name ?? "";
  const iniciales = nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  const datos: [string, string | null | undefined][] = [
    ["Correo", usuario?.correo],
    ["Teléfono", usuario?.telefono],
    [
      "Documento",
      usuario?.numeroDocumento
        ? `${usuario.tipoDocumento ?? ""} ${usuario.numeroDocumento}`.trim()
        : null,
    ],
    ["Supervisor", supervisor?.nombre],
  ];

  return (
    <Shell nombre={session.user.name ?? ""} rol={session.user.rol}>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-white">Mi perfil</h1>
        <p className="mt-1 text-sm text-slate-400">
          Tus datos, tu contraseña y tus avisos.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Tarjeta de perfil */}
        <section className="h-fit rounded-2xl border border-slate-800 bg-slate-900 p-6 md:col-span-1">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-500 text-2xl font-bold text-slate-950">
              {iniciales || "?"}
            </div>
            <h2 className="mt-4 text-lg font-semibold text-white">{nombre}</h2>
            <span className="mt-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-0.5 text-xs font-medium text-amber-400">
              {ROL[session.user.rol] ?? session.user.rol}
            </span>
          </div>

          <dl className="mt-6 space-y-3 border-t border-slate-800 pt-4 text-sm">
            {datos
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">
                    {k}
                  </dt>
                  <dd className="break-words text-slate-200">{v}</dd>
                </div>
              ))}
          </dl>

          <div className="mt-6 flex justify-center border-t border-slate-800 pt-4">
            <LogoutButton />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6 md:col-span-2">
          <nav className="-mt-2 mb-5 flex flex-wrap gap-1 border-b border-slate-800">
            {TABS.map((t) => (
              <Link
                key={t.id}
                href={`/perfil?tab=${t.id}`}
                className={`-mb-px border-b-2 px-4 py-2 text-sm transition ${
                  tab === t.id
                    ? "border-amber-500 font-medium text-amber-400"
                    : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                {t.label}
              </Link>
            ))}
          </nav>

          {tab === "password" && (
            <div>
              <h2 className="text-base font-semibold text-white">
                Cambiar contraseña
              </h2>
              <p className="mb-4 mt-1 text-sm text-slate-400">
                Al cambiarla, se avisa a tu supervisor.
              </p>
              <CambiarPasswordForm />
            </div>
          )}

          {tab === "notificaciones" &&
            (notificaciones.length === 0 ? (
              <p className="text-sm text-slate-400">
                No tienes notificaciones.
              </p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {notificaciones.map((n) => (
                  <li key={n.idNotificacion} className="flex gap-3 py-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                    <div>
                      <p className="text-sm text-slate-200">{n.mensaje}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {new Date(n.fecha).toLocaleString("es-PE", {
                          timeZone: "America/Lima",
                        })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ))}

          {tab === "borrar" && (
            <BorrarNotificaciones
              antiguas={antiguas}
              delMes={delMes}
              mes={mesNombre}
            />
          )}
        </section>
      </div>
    </Shell>
  );
}
