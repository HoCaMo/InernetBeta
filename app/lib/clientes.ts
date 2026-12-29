import { prisma } from "@/app/lib/db";
import { ambitoClientes } from "@/app/lib/cobranzas";
import { estadoCliente } from "@/app/lib/estados";

export async function listarClientes(
  u: { rol: string; idUsuario: number },
  estado?: string,
) {
  const clientes = await prisma.cliente.findMany({
    where: ambitoClientes(u),
    include: {
      asignadoA: {
        select: { nombre: true, supervisor: { select: { nombre: true } } },
      },
      creadoPor: { select: { nombre: true } },
      telefonos: { where: { principal: true }, take: 1 },
      documentos: { take: 1, orderBy: { idDocumento: "asc" } },
      servicios: { orderBy: { idServicio: "asc" } },
    },
    orderBy: { fechaRegistro: "desc" },
  });
  const conEstado = clientes.map((c) => ({
    ...c,
    estadoContrato: estadoCliente(c.servicios),
  }));
  const conteos = {
    todos: conEstado.length,
    ACTIVO: conEstado.filter((c) => c.estadoContrato === "ACTIVO").length,
    SUSPENDIDO: conEstado.filter((c) => c.estadoContrato === "SUSPENDIDO")
      .length,
    BAJA: conEstado.filter((c) => c.estadoContrato === "BAJA").length,
  };
  const filtrados =
    estado === "ACTIVO" || estado === "SUSPENDIDO" || estado === "BAJA"
      ? conEstado.filter((c) => c.estadoContrato === estado)
      : conEstado;
  return { clientes: filtrados, conteos };
}
