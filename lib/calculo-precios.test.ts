import { describe, it, expect } from "vitest";
import {
  combinarDescuentos,
  aplicarTope,
  precioConDescuento,
  elegirMejorOferta,
  TOPE_DESCUENTO_USUARIO,
} from "./calculo-precios";

const d = (
  nombre: string,
  porcentaje: number,
  esAcumulable: boolean,
  tipo = "NIVEL"
) => ({ tipo, nombre, porcentaje, monto: 0, esAcumulable });

describe("combinarDescuentos", () => {
  it("sin descuentos deja el porcentaje en cero", () => {
    expect(combinarDescuentos([])).toEqual({ descuentos: [], porcentaje: 0 });
  });

  it("suma los acumulables entre si", () => {
    const r = combinarDescuentos([
      d("Socie", 15, true),
      d("Nivel 5", 10, true),
    ]);
    expect(r.porcentaje).toBe(25);
    expect(r.descuentos).toHaveLength(2);
  });

  it("con un solo no acumulable aplica ese", () => {
    const r = combinarDescuentos([d("Mutual", 20, false)]);
    expect(r.porcentaje).toBe(20);
  });

  it("entre varios no acumulables se queda con el mayor", () => {
    const r = combinarDescuentos([
      d("Mutual chica", 12, false),
      d("Mutual grande", 20, false),
    ]);
    expect(r.porcentaje).toBe(20);
    expect(r.descuentos[0].nombre).toBe("Mutual grande");
  });

  // Este es el caso que estaba mal: con un no acumulable presente, los
  // acumulables se descartaban aunque sumaran mas, y se cobraba de mas.
  it("elige los acumulables cuando suman mas que el no acumulable", () => {
    const r = combinarDescuentos([
      d("Socie", 15, true),
      d("Nivel 5", 10, true),
      d("Mutual", 20, false),
    ]);
    expect(r.porcentaje).toBe(25);
    expect(r.descuentos.map((x) => x.nombre)).toEqual(["Socie", "Nivel 5"]);
  });

  it("elige el no acumulable cuando conviene mas", () => {
    const r = combinarDescuentos([
      d("Socie", 5, true),
      d("Mutual", 30, false),
    ]);
    expect(r.porcentaje).toBe(30);
    expect(r.descuentos.map((x) => x.nombre)).toEqual(["Mutual"]);
  });

  it("ante un empate se queda con los acumulables", () => {
    const r = combinarDescuentos([
      d("Socie", 10, true),
      d("Nivel", 10, true),
      d("Mutual", 20, false),
    ]);
    expect(r.porcentaje).toBe(20);
    expect(r.descuentos).toHaveLength(2);
  });
});

describe("aplicarTope", () => {
  it("deja pasar lo que esta por debajo del tope", () => {
    expect(aplicarTope(35)).toBe(35);
  });

  it("corta en el tope", () => {
    expect(aplicarTope(80)).toBe(TOPE_DESCUENTO_USUARIO);
  });

  it("no devuelve negativos", () => {
    expect(aplicarTope(-10)).toBe(0);
  });
});

describe("precioConDescuento", () => {
  it("sin descuento cobra el precio de lista", () => {
    expect(precioConDescuento(10000, 1, 0)).toBe(10000);
  });

  it("aplica el porcentaje sobre el total, no sobre una unidad", () => {
    expect(precioConDescuento(10000, 3, 20)).toBe(24000);
  });

  it("nunca deja un precio negativo", () => {
    expect(precioConDescuento(10000, 1, 150)).toBe(0);
  });

  it("un 2x1 sobre dos bonos equivale a pagar uno", () => {
    expect(precioConDescuento(5000, 2, 50)).toBe(5000);
  });
});

describe("elegirMejorOferta", () => {
  it("sin nada aplicable no elige ninguna", () => {
    expect(elegirMejorOferta(0, null)).toBe("NINGUNA");
  });

  it("la promocion gana si supera a los descuentos propios", () => {
    expect(elegirMejorOferta(25, 50)).toBe("PROMOCION");
  });

  it("los descuentos propios ganan si son mayores", () => {
    expect(elegirMejorOferta(40, 20)).toBe("USUARIO");
  });

  it("ante un empate se queda con los descuentos propios", () => {
    expect(elegirMejorOferta(30, 30)).toBe("USUARIO");
  });
});
