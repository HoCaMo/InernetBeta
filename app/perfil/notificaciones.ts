"use server";

import { auth } from "@/auth";
import { prisma } from "@/app/lib/db";
import { revalidatePath } from "next/cache";

// Inicio del mes actual en hora de Lima (UTC-5, sin horario de verano)
export async function inicioMesActual(): Promise<Date> {
  const lima = new Date(
    new Date().toLocaleString("en-US", { timeZone: "America/Lima" }),
  );
  return new Date(Date.UTC(lima.getFullYear(), lima.getMonth(), 1, 5, 0, 0));
}

// Borra las notificaciones del usuario, menos las del mes presente.
export async function borrarNotificacionesAntiguas(): Promise<{
  ok: boolean;
  error: string | null;
  borradas: number;
}> {
  const session = await auth();
  if (!session)
    return { ok: false, error: "No tienes una sesión activa", borradas: 0 };
  try {
    const r = await prisma.notificacion.deleteMany({
      where: {
        idUsuarioDestino: session.user.idUsuario,
        fecha: { lt: await inicioMesActual() },
      },
    });
    revalidatePath("/perfil");
    return { ok: true, error: null, borradas: r.count };
  } catch {
    return {
      ok: false,
      error: "No se pudieron borrar las notificaciones",
      borradas: 0,
    };
  }
}
