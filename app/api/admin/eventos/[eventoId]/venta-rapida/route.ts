import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/admin";
import { crearOrdenOnline, registrarVentaCobrada } from "@/lib/pagos/ordenes";
import { ErrorDePago, esPasarela } from "@/lib/pagos/tipos";

export const dynamic = "force-dynamic";

const MANUALES = { efectivo: "EFECTIVO", transferencia: "TRANSFERENCIA", otro: "OTRO" } as const;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ eventoId: string }> }
) {
  const { eventoId } = await params;
  try {
    const session = await auth();
    if (!session?.user || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { cantidad, email, telefono, metodoPago } = await request.json();
    const usuario = email
      ? await prisma.user.findUnique({ where: { email }, select: { id: true } })
      : null;
    const venta = {
      eventoId,
      cantidad,
      canal: "PUERTA" as const,
      usuarioId: usuario?.id,
      email,
      telefono,
      creadaPor: session.user.id,
    };

    if (esPasarela(metodoPago)) {
      const { orden, checkoutUrl } = await crearOrdenOnline(venta, metodoPago);
      return NextResponse.json({ ordenId: orden.id, checkoutUrl });
    }

    const proveedor = MANUALES[metodoPago as keyof typeof MANUALES];
    if (!proveedor) {
      return NextResponse.json({ error: "Método de pago inválido" }, { status: 400 });
    }
    const { bonos } = await registrarVentaCobrada(venta, proveedor, metodoPago);
    return NextResponse.json({ bonos, metodoPago });
  } catch (error) {
    if (error instanceof ErrorDePago) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error en venta rápida:", error);
    return NextResponse.json({ error: "Error al crear venta rápida" }, { status: 500 });
  }
}
