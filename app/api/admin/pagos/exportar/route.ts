import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isAdmin } from "@/lib/admin";
import { buscarPagos } from "@/lib/pagos/reportes";
import { celdaCsv, diaArgentina } from "@/lib/pagos/resumen";
import { NOMBRES_PROVEEDOR } from "@/lib/pagos/tipos";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user || !isAdmin(session.user.rol)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const pagos = await buscarPagos(Object.fromEntries(new URL(request.url).searchParams));
  const filas = [
    ["Fecha", "Evento", "Comprador", "Email", "Medio", "Canal", "Estado", "Entradas", "Monto", "Comisión", "Comisión estimada", "Neto", "Id en el medio de pago", "Motivo de devolución"],
    ...pagos.map((p) => [
      diaArgentina(p.createdAt),
      p.evento,
      p.comprador,
      p.email,
      NOMBRES_PROVEEDOR[p.proveedor] ?? p.proveedor,
      p.canal,
      p.estado,
      p.entradas,
      p.monto,
      p.comision,
      p.comision === null ? "" : p.comisionEstimada ? "sí" : "no",
      p.monto - (p.comision ?? 0),
      p.proveedorPagoId,
      p.devueltoMotivo,
    ]),
  ];
  // El BOM hace que Excel lea bien los acentos.
  const csv = "﻿" + filas.map((f) => f.map(celdaCsv).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pagos-${diaArgentina(new Date())}.csv"`,
    },
  });
}
