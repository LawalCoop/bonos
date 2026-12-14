/**
 * Reparto de lo recaudado en un evento. Logica pura, sin Prisma: la ruta
 * del bordereau arma los datos y llama a esto para hacer las cuentas.
 */

export interface VentaExternaCalculo {
  /** Precio unitario por la cantidad, antes de comision. */
  bruto: number;
  /** Lo que se quedo la plataforma. Nunca entro al evento. */
  comision: number;
  /** Quien tiene efectivamente esa plata. */
  quienCobro: "ARTISTA" | "BIBLIOTECA";
}

export interface GastoCalculo {
  monto: number;
  esCompartido: boolean;
  /** Solo para gastos compartidos. Si no viene, se parte al medio. */
  porcentajeArtista?: number;
}

export interface EntradaBordereau {
  /** Suma de lo cobrado por la web, ya con descuentos aplicados. */
  recaudadoBonos: number;
  /** Descuentos que la biblioteca decidio absorber ella sola. */
  subsidioBiblioteca?: number;
  ventasExternas?: VentaExternaCalculo[];
  gastos?: GastoCalculo[];
  porcentajeArtista?: number;
  porcentajeBayer?: number;
}

export interface LineaLiquidacion {
  concepto: string;
  monto: number;
}

export interface ResultadoBordereau {
  /** Todo lo que entro, incluida la comision de plataforma. */
  totalGeneral: number;
  comisiones: number;
  /** Lo que efectivamente se reparte. */
  totalAReparto: number;
  gastosCompartidosArtista: number;
  gastosCompartidosBayer: number;
  gastosExclusivos: number;
  artista: { corresponde: number; yaCobro: number; detalle: LineaLiquidacion[]; aTransferir: number };
  bayer: { corresponde: number; enCaja: number; detalle: LineaLiquidacion[]; leQueda: number };
}

export function calcularBordereau(e: EntradaBordereau): ResultadoBordereau {
  const externas = e.ventasExternas ?? [];
  const gastos = e.gastos ?? [];
  const pctArtista = e.porcentajeArtista ?? 70;
  const pctBayer = e.porcentajeBayer ?? 30;
  const subsidio = e.subsidioBiblioteca ?? 0;

  const brutoExternas = externas.reduce((s, v) => s + v.bruto, 0);
  const comisiones = externas.reduce((s, v) => s + v.comision, 0);
  const netoDe = (v: VentaExternaCalculo) => v.bruto - v.comision;

  const externasArtista = externas
    .filter((v) => v.quienCobro === "ARTISTA")
    .reduce((s, v) => s + netoDe(v), 0);
  const externasBiblioteca = externas
    .filter((v) => v.quienCobro === "BIBLIOTECA")
    .reduce((s, v) => s + netoDe(v), 0);

  // Los gastos compartidos se prorratean; los exclusivos los paga la Bayer.
  let gastosCompArtista = 0;
  let gastosCompBayer = 0;
  let gastosExclusivos = 0;
  for (const g of gastos) {
    if (g.esCompartido) {
      const pa = g.porcentajeArtista ?? 50;
      gastosCompArtista += (g.monto * pa) / 100;
      gastosCompBayer += (g.monto * (100 - pa)) / 100;
    } else {
      gastosExclusivos += g.monto;
    }
  }

  // El subsidio se suma al pozo: al artista se le liquida como si esos
  // bonos se hubieran vendido a precio de lista.
  const totalAReparto =
    e.recaudadoBonos + (brutoExternas - comisiones) + subsidio;

  // Primero se reparte el total y despues cada parte descuenta su porcion
  // de los gastos compartidos. Al reves —restando los gastos del pozo antes
  // de repartir— el porcentaje asignado a cada gasto se pierde: el artista
  // terminaba absorbiendo su porcentaje de reparto (70%) en vez del que se
  // le habia asignado al gasto.
  const correspondeArtista = (totalAReparto * pctArtista) / 100;
  const correspondeBayer = (totalAReparto * pctBayer) / 100;

  const aTransferir = correspondeArtista - gastosCompArtista - externasArtista;
  const leQueda =
    correspondeBayer - gastosCompBayer - gastosExclusivos - subsidio;

  const detalleArtista: LineaLiquidacion[] = [
    { concepto: `Le corresponde (${pctArtista}% de lo recaudado)`, monto: correspondeArtista },
  ];
  if (gastosCompArtista > 0)
    detalleArtista.push({ concepto: "Gastos compartidos (su parte)", monto: -gastosCompArtista });
  if (externasArtista > 0)
    detalleArtista.push({ concepto: "Ya cobrado en ventas externas", monto: -externasArtista });

  const detalleBayer: LineaLiquidacion[] = [
    { concepto: `Le corresponde (${pctBayer}% de lo recaudado)`, monto: correspondeBayer },
  ];
  if (gastosCompBayer > 0)
    detalleBayer.push({ concepto: "Gastos compartidos (su parte)", monto: -gastosCompBayer });
  if (gastosExclusivos > 0)
    detalleBayer.push({ concepto: "Gastos exclusivos", monto: -gastosExclusivos });
  if (subsidio > 0)
    detalleBayer.push({ concepto: "Descuentos asumidos por la biblioteca", monto: -subsidio });

  return {
    totalGeneral: e.recaudadoBonos + brutoExternas,
    comisiones,
    totalAReparto,
    gastosCompartidosArtista: gastosCompArtista,
    gastosCompartidosBayer: gastosCompBayer,
    gastosExclusivos,
    artista: { corresponde: correspondeArtista, yaCobro: externasArtista, detalle: detalleArtista, aTransferir },
    bayer: { corresponde: correspondeBayer, enCaja: externasBiblioteca, detalle: detalleBayer, leQueda },
  };
}
