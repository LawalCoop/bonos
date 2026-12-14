/** Filtros y totales de los reportes. Sin base de datos, para poder probarlos. */

const HORA_ARGENTINA = 3 * 3_600_000;

export interface Filtros {
  desde?: string;
  hasta?: string;
  evento?: string;
  proveedor?: string;
  canal?: string;
  estado?: string;
}

/** Los dias del filtro son dias de Argentina (UTC-3). */
export function rangoFechas({ desde, hasta }: Filtros) {
  const fecha = (texto: string | undefined, hora: string) => {
    if (!texto || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return undefined;
    const d = new Date(`${texto}T${hora}-03:00`);
    return Number.isNaN(d.getTime()) ? undefined : d;
  };
  return { gte: fecha(desde, "00:00:00.000"), lte: fecha(hasta, "23:59:59.999") };
}

export const diaArgentina = (d: Date) =>
  new Date(d.getTime() - HORA_ARGENTINA).toISOString().slice(0, 10);

export interface PagoResumible {
  monto: number;
  estado: string;
  comision: number | null;
  proveedor: string;
  evento: string;
  createdAt: Date;
  entradas: number;
}

export interface Corte {
  clave: string;
  operaciones: number;
  entradas: number;
  cobrado: number;
  comisiones: number;
}

export function resumir(pagos: PagoResumible[]) {
  // Solo lo aprobado es plata que entro. Devueltos y duplicados van aparte.
  const vigentes = pagos.filter((p) => p.estado === "APPROVED");
  const suma = (lista: PagoResumible[], campo: (p: PagoResumible) => number) =>
    lista.reduce((s, p) => s + campo(p), 0);

  const cortar = (clave: (p: PagoResumible) => string): Corte[] => {
    const grupos = new Map<string, Corte>();
    for (const p of vigentes) {
      const k = clave(p);
      const g = grupos.get(k) ?? { clave: k, operaciones: 0, entradas: 0, cobrado: 0, comisiones: 0 };
      g.operaciones++;
      g.entradas += p.entradas;
      g.cobrado += p.monto;
      g.comisiones += p.comision ?? 0;
      grupos.set(k, g);
    }
    return [...grupos.values()];
  };

  const cobrado = suma(vigentes, (p) => p.monto);
  const comisiones = suma(vigentes, (p) => p.comision ?? 0);
  return {
    operaciones: vigentes.length,
    entradas: suma(vigentes, (p) => p.entradas),
    cobrado,
    comisiones,
    neto: cobrado - comisiones,
    ticketPromedio: vigentes.length ? cobrado / vigentes.length : 0,
    devuelto: suma(pagos.filter((p) => p.estado === "DEVUELTO"), (p) => p.monto),
    duplicados: pagos.filter((p) => p.estado === "DUPLICADO").length,
    porMedio: cortar((p) => p.proveedor).sort((a, b) => b.cobrado - a.cobrado),
    porEvento: cortar((p) => p.evento).sort((a, b) => b.cobrado - a.cobrado),
    porDia: cortar((p) => diaArgentina(p.createdAt)).sort((a, b) => a.clave.localeCompare(b.clave)),
  };
}

/** Evita que Excel ejecute como formula un texto que cargo una persona. */
export function celdaCsv(valor: unknown) {
  let texto = valor === null || valor === undefined ? "" : String(valor);
  if (typeof valor === "string" && /^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
}
