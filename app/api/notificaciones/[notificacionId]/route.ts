import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

// Marca una notificacion como leida. El id es el de NotificacionUsuario,
// asi que ya viene acotado al usuario; igual se valida la pertenencia.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ notificacionId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { notificacionId } = await params;

    const existente = await prisma.notificacionUsuario.findUnique({
      where: { id: notificacionId },
      select: { usuarioId: true },
    });

    if (!existente || existente.usuarioId !== session.user.id) {
      return NextResponse.json(
        { error: "Notificacion no encontrada" },
        { status: 404 }
      );
    }

    const actualizada = await prisma.notificacionUsuario.update({
      where: { id: notificacionId },
      data: { leida: true, fechaLeida: new Date() },
    });

    return NextResponse.json({ id: actualizada.id, leida: actualizada.leida });
  } catch (error) {
    console.error("Error marking notificacion:", error);
    return NextResponse.json(
      { error: "Error al marcar notificacion" },
      { status: 500 }
    );
  }
}
