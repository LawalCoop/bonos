import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

// Marca todas las notificaciones del usuario como leidas.
export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { count } = await prisma.notificacionUsuario.updateMany({
      where: { usuarioId: session.user.id, leida: false },
      data: { leida: true, fechaLeida: new Date() },
    });

    return NextResponse.json({ marcadas: count });
  } catch (error) {
    console.error("Error marking all notificaciones:", error);
    return NextResponse.json(
      { error: "Error al marcar notificaciones" },
      { status: 500 }
    );
  }
}
