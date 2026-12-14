export const PASARELAS = ["MERCADOPAGO", "BPN"] as const;
export type PasarelaId = (typeof PASARELAS)[number];
export type Proveedor = PasarelaId | "EFECTIVO" | "TRANSFERENCIA" | "OTRO";
export type Canal = "WEB" | "PUERTA" | "MANUAL";

export const NOMBRES_PROVEEDOR: Record<string, string> = {
  MERCADOPAGO: "Mercado Pago",
  BPN: "BPN Pagos",
  EFECTIVO: "Efectivo",
  TRANSFERENCIA: "Transferencia",
  OTRO: "Otro",
};

export function esPasarela(valor: unknown): valor is PasarelaId {
  return PASARELAS.includes(valor as PasarelaId);
}

export interface DatosCobro {
  ordenId: string;
  titulo: string;
  monto: number;
  email?: string | null;
  nombre?: string | null;
  venceEn: Date;
  minutos: number;
  urlExito: string;
  urlError: string;
  urlPendiente: string;
}

export interface Cobro {
  proveedorOrdenId: string;
  proveedorNumero?: string;
  checkoutUrl: string;
}

export interface Consulta {
  estado: "APROBADO" | "PENDIENTE" | "RECHAZADO";
  /** Estado tal cual lo informo la pasarela. */
  crudo: string;
  pagoId?: string;
  monto?: number;
  metodo?: string;
  comision?: number;
}

export interface Pasarela {
  id: PasarelaId;
  nombre: string;
  configurada(): Promise<boolean>;
  crearCobro(datos: DatosCobro): Promise<Cobro>;
  consultar(
    orden: { id: string; proveedorOrdenId: string | null },
    pagoId?: string
  ): Promise<Consulta>;
}

/** Error con un mensaje que se le puede mostrar a quien compra. */
export class ErrorDePago extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
