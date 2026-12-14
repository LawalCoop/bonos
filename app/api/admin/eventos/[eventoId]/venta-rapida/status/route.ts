import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/admin";
import { verificarOrden } from "@/lib/pagos/ordenes";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ eventoId: string }> }
) {
  try {
    const { eventoId } = await params;
    const session = await auth();
    if (!session?.user || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const ordenId = new URL(request.url).searchParams.get("ordenId");
    const propia = ordenId
      ? await prisma.orden.findFirst({ where: { id: ordenId, eventoId } })
      : null;
    if (!propia) {
      return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });
    }

    const orden = await verificarOrden(propia.id);
    if (orden?.estado !== "APROBADA") {
      return NextResponse.json({ status: "pending", estado: orden?.estado });
    }

    const bono = await prisma.bono.findFirst({ where: { pago: { ordenId: propia.id } } });
    return NextResponse.json({ status: "approved", bonoQR: bono?.codigo, bonoCode: bono?.codigo });
  } catch (error) {
    console.error("Error verificando el pago:", error);
    return NextResponse.json({ error: "Error al verificar estado de pago" }, { status: 500 });
  }
}
