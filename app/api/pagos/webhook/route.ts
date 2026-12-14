import { NextResponse } from "next/server";
import { Payment } from "mercadopago";
import { prisma } from "@/lib/prisma";
import { clienteMercadoPago } from "@/lib/pagos/mercadopago";
import { verificarOrden } from "@/lib/pagos/ordenes";
import { acreditarPagoAnterior } from "@/lib/pagos/anteriores";

export const dynamic = "force-dynamic";

/** Aviso de Mercado Pago. Solo trae un id: el estado se le consulta a la API. */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const query = new URL(request.url).searchParams;
    const tipo = body.type ?? query.get("type");
    const id = body.data?.id ?? query.get("data.id");

    if (tipo !== "payment") return NextResponse.json({ received: true });
    if (!id) return NextResponse.json({ error: "No payment ID" }, { status: 400 });

    const pago = await new Payment(await clienteMercadoPago()).get({ id });

    const orden = pago.external_reference
      ? await prisma.orden.findUnique({ where: { id: pago.external_reference } })
      : null;

    if (orden) await verificarOrden(orden.id, String(pago.id));
    else await acreditarPagoAnterior(pago);

    return NextResponse.json({ received: true });
  } catch (error) {
    // Un 500 hace que Mercado Pago reintente.
    console.error("Error procesando el aviso de Mercado Pago:", error);
    return NextResponse.json({ error: "Error procesando pago" }, { status: 500 });
  }
}
