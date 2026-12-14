import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verificarOrden } from "@/lib/pagos/ordenes";

export const dynamic = "force-dynamic";

/**
 * Aviso de BPN. No viene firmado, asi que su contenido no se cree: solo
 * indica que orden hay que ir a consultar.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const id = new URL(request.url).searchParams.get("orden");
    const uuid = body?.data?.order?.uuid;

    const orden = id
      ? await prisma.orden.findFirst({ where: { id, proveedor: "BPN" } })
      : uuid
        ? await prisma.orden.findFirst({ where: { proveedor: "BPN", proveedorOrdenId: String(uuid) } })
        : null;

    if (!orden) return NextResponse.json({ error: "Orden desconocida" }, { status: 404 });

    await verificarOrden(orden.id);
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Error procesando el aviso de BPN:", error);
    return NextResponse.json({ error: "Error procesando pago" }, { status: 500 });
  }
}
