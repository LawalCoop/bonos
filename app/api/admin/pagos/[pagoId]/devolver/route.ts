import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isAdmin } from "@/lib/admin";
import { anularPago } from "@/lib/pagos/ordenes";
import { ErrorDePago } from "@/lib/pagos/tipos";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ pagoId: string }> }
) {
  try {
    const { pagoId } = await params;
    const session = await auth();
    if (!session?.user || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    const { motivo } = await request.json();
    if (!motivo?.trim()) {
      return NextResponse.json({ error: "Escribí el motivo" }, { status: 400 });
    }
    return NextResponse.json(await anularPago(pagoId, session.user.id, motivo.trim()));
  } catch (error) {
    if (error instanceof ErrorDePago) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error registrando la devolución:", error);
    return NextResponse.json({ error: "No se pudo registrar la devolución" }, { status: 500 });
  }
}
