import { NextResponse } from "next/server";
import { pasarelasDisponibles } from "@/lib/pagos/pasarelas";

export const dynamic = "force-dynamic";

/** Medios de pago online habilitados. */
export async function GET() {
  return NextResponse.json(await pasarelasDisponibles());
}
