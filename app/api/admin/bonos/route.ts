import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/admin";
import { registrarVentaCobrada } from "@/lib/pagos/ordenes";
import { ErrorDePago } from "@/lib/pagos/tipos";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await auth();

    if (!session?.user || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { eventoId, cantidad, metodoPago, email, telefono, nombre } = await request.json();

    if (!eventoId) {
      return NextResponse.json({ error: "Evento requerido" }, { status: 400 });
    }

    const usuario = email
      ? await prisma.user.findUnique({ where: { email }, select: { id: true } })
      : null;

    // El alta manual es de ventas ya cobradas fuera de la web.
    const proveedor =
      metodoPago === "efectivo" ? "EFECTIVO" : metodoPago === "transferencia" ? "TRANSFERENCIA" : "OTRO";

    const { bonos } = await registrarVentaCobrada(
      {
        eventoId,
        cantidad,
        canal: "MANUAL",
        usuarioId: usuario?.id,
        email,
        telefono,
        nombre,
        creadaPor: session.user.id,
      },
      proveedor,
      metodoPago
    );

    return NextResponse.json({
      bonos,
      message: `${bonos.length} bono(s) creado(s) exitosamente`,
    });
  } catch (error) {
    if (error instanceof ErrorDePago) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error creando bono manual:", error);
    return NextResponse.json({ error: "Error al crear bono" }, { status: 500 });
  }
}
