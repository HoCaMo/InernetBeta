"use server";

// SOLO si no puedes recuperar tu actions.ts original desde Git.
// Reemplaza a tu cambiarPassword con una versión equivalente.
import { auth } from "@/auth";
import { prisma } from "@/app/lib/db";
import bcrypt from "bcryptjs";

export async function cambiarPassword(
  formData: FormData,
): Promise<{ ok: boolean; error: string | null }> {
  const session = await auth();
  if (!session) return { ok: false, error: "No tienes una sesión activa" };

  const actual = String(formData.get("passwordActual") ?? "");
  const nueva = String(formData.get("passwordNueva") ?? "");
  const confirmar = String(formData.get("confirmarPassword") ?? "");
  if (nueva.length < 6)
    return {
      ok: false,
      error: "La contraseña debe tener al menos 6 caracteres",
    };
  if (nueva !== confirmar)
    return { ok: false, error: "La confirmación no coincide" };

  const u = await prisma.usuario.findUnique({
    where: { idUsuario: session.user.idUsuario },
  });
  if (!u) return { ok: false, error: "Usuario no encontrado" };
  if (!(await bcrypt.compare(actual, u.passwordHash))) {
    return { ok: false, error: "La contraseña actual es incorrecta" };
  }

  await prisma.usuario.update({
    where: { idUsuario: u.idUsuario },
    data: { passwordHash: await bcrypt.hash(nueva, 10) },
  });
  if (u.idSupervisor) {
    await prisma.notificacion.create({
      data: {
        idUsuarioDestino: u.idSupervisor,
        mensaje: `${u.nombre} renovó su contraseña.`,
      },
    });
  }
  return { ok: true, error: null };
}
