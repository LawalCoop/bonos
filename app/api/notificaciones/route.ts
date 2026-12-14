import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Notificaciones del usuario logueado, mas recientes primero.
export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const limite = Math.min(Number(searchParams.get("limite")) || 20, 50);
    const soloNoLeidas = searchParams.get("noLeidas") === "true";

    const [items, noLeidas] = await Promise.all([
      prisma.notificacionUsuario.findMany({
        where: {
          usuarioId: session.user.id,
          ...(soloNoLeidas ? { leida: false } : {}),
        },
        include: {
          notificacion: {
            include: {
              evento: { select: { nombre: true, slug: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: limite,
      }),
      prisma.notificacionUsuario.count({
        where: { usuarioId: session.user.id, leida: false },
      }),
    ]);

    return NextResponse.json({
      noLeidas,
      notificaciones: items.map((n) => ({
        id: n.id,
        leida: n.leida,
        fechaLeida: n.fechaLeida,
        createdAt: n.createdAt,
        tipo: n.notificacion.tipo,
        titulo: n.notificacion.titulo,
        mensaje: n.notificacion.mensaje,
        evento: n.notificacion.evento,
      })),
    });
  } catch (error) {
    console.error("Error fetching notificaciones:", error);
    return NextResponse.json(
      { error: "Error al obtener notificaciones" },
      { status: 500 }
    );
  }
}
