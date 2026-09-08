import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/admin";

// Borra una notificacion. El reparto se borra en cascada.
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ notificacionId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { notificacionId } = await params;

    const existente = await prisma.notificacion.findUnique({
      where: { id: notificacionId },
      select: { id: true },
    });

    if (!existente) {
      return NextResponse.json(
        { error: "Notificacion no encontrada" },
        { status: 404 }
      );
    }

    await prisma.notificacion.delete({ where: { id: notificacionId } });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error deleting notificacion:", error);
    return NextResponse.json(
      { error: "Error al eliminar notificacion" },
      { status: 500 }
    );
  }
}
