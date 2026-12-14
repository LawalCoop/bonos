import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isAdmin } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { verificarOrden } from "@/lib/pagos/ordenes";
import { PASARELAS } from "@/lib/pagos/tipos";

export const dynamic = "force-dynamic";

const DIAS = 7;
const LOTE = 20;

/** Consulta a la pasarela una orden, o las ultimas sin completar. */
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user || !isAdmin(session.user.rol)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { ordenId } = await request.json().catch(() => ({}));
  const ordenes = await prisma.orden.findMany({
    where: ordenId
      ? { id: ordenId }
      : {
          proveedor: { in: [...PASARELAS] },
          estado: { in: ["PENDIENTE", "VENCIDA", "RECHAZADA"] },
          createdAt: { gte: new Date(Date.now() - DIAS * 86_400_000) },
        },
    orderBy: { updatedAt: "asc" },
    take: LOTE,
    select: { id: true },
  });

  let aprobadas = 0;
  let errores = 0;
  for (const { id } of ordenes) {
    try {
      if ((await verificarOrden(id))?.estado === "APROBADA") aprobadas++;
    } catch (error) {
      console.error(`Error verificando la orden ${id}:`, error);
      errores++;
    }
  }
  return NextResponse.json({ revisadas: ordenes.length, aprobadas, errores });
}
