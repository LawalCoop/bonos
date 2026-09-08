import { prisma } from "@/lib/prisma";

export type SegmentacionNotificacion = {
  eventoId?: string | null;
  paraTodos?: boolean;
  paraAsistentes?: boolean;
  paraAsociados?: boolean;
  paraNivel?: number | null;
};

/**
 * Resuelve a que usuarios les corresponde una notificacion segun su
 * segmentacion. Los criterios se suman: un usuario que cumple cualquiera
 * de los marcados la recibe, y aparece una sola vez.
 *
 * - paraTodos:      todos los usuarios registrados
 * - paraAsistentes: quienes compraron un bono del evento indicado
 * - paraAsociados:  socies de la biblioteca
 * - paraNivel:      quienes alcanzaron ese nivel o uno mayor
 */
export async function resolverDestinatarios(
  seg: SegmentacionNotificacion
): Promise<string[]> {
  const ids = new Set<string>();

  if (seg.paraTodos) {
    const todos = await prisma.user.findMany({ select: { id: true } });
    todos.forEach((u) => ids.add(u.id));
    // Con paraTodos ya estan todos; el resto de los criterios no suma.
    return Array.from(ids);
  }

  if (seg.paraAsistentes && seg.eventoId) {
    const asistentes = await prisma.bono.findMany({
      where: {
        eventoId: seg.eventoId,
        estado: { in: ["PAGADO", "UTILIZADO"] },
      },
      select: { usuarioId: true },
      distinct: ["usuarioId"],
    });
    asistentes.forEach((b) => b.usuarioId && ids.add(b.usuarioId));
  }

  if (seg.paraAsociados) {
    const socios = await prisma.user.findMany({
      where: { esAsociado: true },
      select: { id: true },
    });
    socios.forEach((u) => ids.add(u.id));
  }

  if (seg.paraNivel != null) {
    const porNivel = await prisma.user.findMany({
      where: { nivel: { gte: seg.paraNivel } },
      select: { id: true },
    });
    porNivel.forEach((u) => ids.add(u.id));
  }

  return Array.from(ids);
}

/** Cuenta las notificaciones sin leer de un usuario. */
export async function contarNoLeidas(usuarioId: string): Promise<number> {
  return prisma.notificacionUsuario.count({
    where: { usuarioId, leida: false },
  });
}
