import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { crearOrdenOnline } from "@/lib/pagos/ordenes";
import { ErrorDePago } from "@/lib/pagos/tipos";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { eventoId, cantidad, medio } = await request.json();
    if (!eventoId) {
      return NextResponse.json({ error: "Faltan datos requeridos" }, { status: 400 });
    }

    const { orden, checkoutUrl } = await crearOrdenOnline(
      {
        eventoId,
        cantidad,
        canal: "WEB",
        usuarioId: session.user.id,
        email: session.user.email,
        nombre: session.user.name,
      },
      medio
    );

    return NextResponse.json({ ordenId: orden.id, checkoutUrl });
  } catch (error) {
    if (error instanceof ErrorDePago) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error creando el pago:", error);
    return NextResponse.json({ error: "Error al crear el pago" }, { status: 500 });
  }
}
