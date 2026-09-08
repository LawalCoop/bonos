/**
 * Logica pura de precios: no toca la base ni depende de Prisma, asi que se
 * puede probar sola. Las funciones que consultan datos viven en
 * lib/descuentos.ts y usan estas para decidir.
 */

export const TOPE_DESCUENTO_USUARIO = 50;

export interface DescuentoAplicado {
  tipo: string;
  nombre: string;
  porcentaje: number;
  monto: number;
  quienAsume?: string;
}

export interface CombinacionDescuentos {
  descuentos: DescuentoAplicado[];
  porcentaje: number;
}

/**
 * Combina los descuentos de una persona.
 *
 * Un descuento no acumulable no se suma con los demas, pero tampoco los
 * anula: se compara la suma de los acumulables contra el mejor de los no
 * acumulables y se aplica la opcion que deje el precio mas bajo.
 */
export function combinarDescuentos(
  todos: Array<DescuentoAplicado & { esAcumulable: boolean }>
): CombinacionDescuentos {
  const acumulables = todos.filter((d) => d.esAcumulable);
  const noAcumulables = todos.filter((d) => !d.esAcumulable);

  const sumaAcumulables = acumulables.reduce((s, d) => s + d.porcentaje, 0);
  const mejorNoAcumulable = noAcumulables.length
    ? noAcumulables.reduce((mejor, d) =>
        d.porcentaje > mejor.porcentaje ? d : mejor
      )
    : null;

  if (mejorNoAcumulable && mejorNoAcumulable.porcentaje > sumaAcumulables) {
    return { descuentos: [mejorNoAcumulable], porcentaje: mejorNoAcumulable.porcentaje };
  }
  if (acumulables.length > 0) {
    return { descuentos: acumulables, porcentaje: sumaAcumulables };
  }
  if (mejorNoAcumulable) {
    return { descuentos: [mejorNoAcumulable], porcentaje: mejorNoAcumulable.porcentaje };
  }
  return { descuentos: [], porcentaje: 0 };
}

/** Ningun descuento de usuario puede pasar del tope acumulado. */
export function aplicarTope(
  porcentaje: number,
  tope: number = TOPE_DESCUENTO_USUARIO
): number {
  return Math.min(Math.max(porcentaje, 0), tope);
}

/**
 * Precio final de una compra. Nunca devuelve negativo: un descuento mayor
 * al 100% deja el bono en cero, no en deuda.
 */
export function precioConDescuento(
  precioUnitario: number,
  cantidad: number,
  porcentaje: number
): number {
  const base = precioUnitario * cantidad;
  return Math.max(base - (base * porcentaje) / 100, 0);
}

/** Entre la promocion y los descuentos propios gana el que deje menor precio. */
export function elegirMejorOferta(
  porcentajeUsuario: number,
  porcentajePromocion: number | null
): "USUARIO" | "PROMOCION" | "NINGUNA" {
  const promo = porcentajePromocion ?? 0;
  if (promo <= 0 && porcentajeUsuario <= 0) return "NINGUNA";
  return promo > porcentajeUsuario ? "PROMOCION" : "USUARIO";
}
