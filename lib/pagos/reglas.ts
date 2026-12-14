/** Reglas de pagos sin base de datos ni red, para poder probarlas. */
import type { Consulta } from "./tipos";

export const aCentavos = (pesos: number) => Math.round(pesos * 100);

export const montoInsuficiente = (cobrado: number, esperado: number) =>
  aCentavos(cobrado) < aCentavos(esperado);

export function cantidadValida(valor: unknown, maximo: number): number | null {
  const n = typeof valor === "string" ? Number(valor) : valor;
  return Number.isInteger(n) && (n as number) >= 1 && (n as number) <= maximo
    ? (n as number)
    : null;
}

/**
 * Traduce la respuesta de GET /api/v2/orders/{uuid}. La documentacion solo
 * muestra SUCCESS y APPROVED: todo lo que no sea claramente aprobado queda
 * pendiente, nunca se acredita por las dudas.
 */
export function consultaDesdeBpn(atributos: any): Consulta {
  const pagos: any[] = [...(atributos?.payments ?? []), atributos?.payment].filter(Boolean);
  const estado = String(atributos?.status ?? "").toUpperCase();
  const aprobado = pagos.find((p) => String(p.status).toUpperCase() === "APPROVED");
  const crudo = [estado, ...pagos.map((p) => p.status)].filter(Boolean).join(" / ");

  if (aprobado || (estado === "SUCCESS" && pagos.length === 0)) {
    const centavos = Number(atributos?.price?.amount);
    return {
      estado: "APROBADO",
      crudo,
      pagoId: String(aprobado?.id ?? atributos?.uuid),
      monto: Number.isFinite(centavos) && centavos > 0 ? centavos / 100 : undefined,
    };
  }

  const rechazado = ["REJECTED", "DECLINED", "FAILED"].some(
    (r) => estado === r || pagos.some((p) => String(p.status).toUpperCase() === r)
  );
  return { estado: rechazado ? "RECHAZADO" : "PENDIENTE", crudo };
}
