import { describe, expect, it } from "vitest";
import { aCentavos, cantidadValida, consultaDesdeBpn, montoInsuficiente } from "./reglas";
import { celdaCsv, diaArgentina, rangoFechas, resumir } from "./resumen";

describe("reglas de cobro", () => {
  it("pasa a centavos sin errores de redondeo", () => {
    expect(aCentavos(1100.1)).toBe(110010);
    expect(aCentavos(0.29)).toBe(29);
  });

  it("detecta que se cobro de menos", () => {
    expect(montoInsuficiente(999.99, 1000)).toBe(true);
    expect(montoInsuficiente(1000, 1000)).toBe(false);
  });

  it("rechaza cantidades raras", () => {
    for (const mala of [0, -1, 1.5, 11, "abc", undefined]) expect(cantidadValida(mala, 10)).toBeNull();
    expect(cantidadValida("3", 10)).toBe(3);
  });
});

describe("respuesta de BPN", () => {
  it("aprueba y pasa el monto a pesos", () => {
    const r = consultaDesdeBpn({
      status: "SUCCESS",
      price: { currency: "032", amount: 150000 },
      payments: [{ id: 7, status: "APPROVED" }],
    });
    expect(r).toMatchObject({ estado: "APROBADO", pagoId: "7", monto: 1500 });
  });

  it("no aprueba lo que no conoce", () => {
    expect(consultaDesdeBpn({ status: "ALGO_NUEVO" }).estado).toBe("PENDIENTE");
    expect(consultaDesdeBpn({ status: "SUCCESS", payment: { status: "DECLINED" } }).estado).toBe("RECHAZADO");
    expect(consultaDesdeBpn(undefined).estado).toBe("PENDIENTE");
  });
});

describe("reportes", () => {
  const pago = (extra: object) => ({
    monto: 1000,
    estado: "APPROVED",
    comision: 40,
    proveedor: "BPN",
    evento: "A",
    createdAt: new Date("2026-12-15T02:00:00Z"),
    entradas: 2,
    ...extra,
  });

  it("no cuenta como ingreso lo devuelto ni lo duplicado", () => {
    const r = resumir([pago({}), pago({ estado: "DEVUELTO" }), pago({ estado: "DUPLICADO" })]);
    expect(r).toMatchObject({ cobrado: 1000, neto: 960, entradas: 2, devuelto: 1000, duplicados: 1 });
  });

  it("agrupa por dia de Argentina", () => {
    expect(diaArgentina(new Date("2026-12-15T02:00:00Z"))).toBe("2026-12-14");
    expect(rangoFechas({ desde: "2026-12-14" }).gte?.toISOString()).toBe("2026-12-14T03:00:00.000Z");
  });

  it("neutraliza formulas en el CSV", () => {
    expect(celdaCsv("=1+1")).toBe(`"'=1+1"`);
    expect(celdaCsv(-5)).toBe(`"-5"`);
  });
});
