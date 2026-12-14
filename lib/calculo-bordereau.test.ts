import { describe, it, expect } from "vitest";
import { calcularBordereau } from "./calculo-bordereau";

describe("bordereau sin complicaciones", () => {
  it("reparte 70/30 cuando solo hubo venta web", () => {
    const r = calcularBordereau({ recaudadoBonos: 100000 });
    expect(r.artista.aTransferir).toBe(70000);
    expect(r.bayer.leQueda).toBe(30000);
  });

  it("respeta el porcentaje que tenga cargado el evento", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      porcentajeArtista: 60,
      porcentajeBayer: 40,
    });
    expect(r.artista.aTransferir).toBe(60000);
    expect(r.bayer.leQueda).toBe(40000);
  });

  it("todo lo recaudado termina repartido", () => {
    const r = calcularBordereau({ recaudadoBonos: 87500 });
    expect(r.artista.aTransferir + r.bayer.leQueda).toBeCloseTo(87500, 2);
  });
});

describe("ventas externas", () => {
  // Antes quedaban fuera del reparto pero igual se le restaban al artista,
  // y la biblioteca cobraba menos de lo pactado.
  it("entran al pozo y la Bayer cobra su porcentaje sobre el total", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      ventasExternas: [{ bruto: 20000, comision: 0, quienCobro: "ARTISTA" }],
    });
    expect(r.totalAReparto).toBe(120000);
    expect(r.bayer.leQueda).toBe(36000);
  });

  it("descuenta la comision de la plataforma antes de repartir", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      ventasExternas: [{ bruto: 50000, comision: 5000, quienCobro: "ARTISTA" }],
    });
    expect(r.totalGeneral).toBe(150000);
    expect(r.totalAReparto).toBe(145000);
    expect(r.artista.corresponde).toBeCloseTo(101500, 2);
    expect(r.artista.aTransferir).toBeCloseTo(56500, 2);
  });

  it("si la cobro la biblioteca no se le descuenta al artista", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      ventasExternas: [{ bruto: 50000, comision: 0, quienCobro: "BIBLIOTECA" }],
    });
    expect(r.artista.yaCobro).toBe(0);
    expect(r.artista.aTransferir).toBe(105000);
    expect(r.bayer.enCaja).toBe(50000);
  });

  it("maneja ventas de las dos partes en el mismo evento", () => {
    const r = calcularBordereau({
      recaudadoBonos: 60000,
      ventasExternas: [
        { bruto: 40000, comision: 4000, quienCobro: "ARTISTA" },
        { bruto: 20000, comision: 0, quienCobro: "BIBLIOTECA" },
      ],
    });
    expect(r.totalAReparto).toBe(116000);
    expect(r.artista.yaCobro).toBe(36000);
    expect(r.bayer.enCaja).toBe(20000);
  });

  it("da negativo si el artista cobro mas de lo que le tocaba", () => {
    const r = calcularBordereau({
      recaudadoBonos: 10000,
      ventasExternas: [{ bruto: 50000, comision: 0, quienCobro: "ARTISTA" }],
    });
    expect(r.artista.aTransferir).toBeLessThan(0);
  });
});

describe("gastos", () => {
  it("cada parte descuenta su porcion del gasto compartido", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      gastos: [{ monto: 10000, esCompartido: true, porcentajeArtista: 50 }],
    });
    expect(r.gastosCompartidosArtista).toBe(5000);
    expect(r.gastosCompartidosBayer).toBe(5000);
    // 70.000 menos su mitad del gasto. Antes daba 63.000 porque el gasto
    // se restaba del pozo y el artista absorbia el 70% en vez del 50%.
    expect(r.artista.aTransferir).toBe(65000);
    expect(r.bayer.leQueda).toBe(25000);
  });

  it("un gasto compartido lo pagan entre los dos, no de mas", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      gastos: [{ monto: 10000, esCompartido: true, porcentajeArtista: 50 }],
    });
    expect(r.artista.aTransferir + r.bayer.leQueda).toBeCloseTo(90000, 2);
  });

  it("respeta un reparto de gasto que no sea mitad y mitad", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      gastos: [{ monto: 10000, esCompartido: true, porcentajeArtista: 80 }],
    });
    expect(r.gastosCompartidosArtista).toBe(8000);
    expect(r.gastosCompartidosBayer).toBe(2000);
    // El 80% asignado al gasto se respeta de verdad en la liquidacion.
    expect(r.artista.aTransferir).toBe(62000);
    expect(r.bayer.leQueda).toBe(28000);
  });

  it("los exclusivos los descuenta solo la Bayer", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      gastos: [{ monto: 5000, esCompartido: false }],
    });
    expect(r.artista.aTransferir).toBe(70000);
    expect(r.bayer.leQueda).toBe(25000);
  });
});

describe("descuentos que asume la biblioteca", () => {
  it("el artista cobra sobre el precio de lista y la Bayer pone la diferencia", () => {
    const sinSubsidio = calcularBordereau({ recaudadoBonos: 8000 });
    const conSubsidio = calcularBordereau({
      recaudadoBonos: 8000,
      subsidioBiblioteca: 2000,
    });
    expect(sinSubsidio.artista.aTransferir).toBe(5600);
    expect(conSubsidio.artista.aTransferir).toBe(7000);
    expect(conSubsidio.bayer.leQueda).toBe(1000);
  });

  it("la plata sigue cerrando: nadie inventa ni pierde", () => {
    const r = calcularBordereau({ recaudadoBonos: 8000, subsidioBiblioteca: 2000 });
    expect(r.artista.aTransferir + r.bayer.leQueda).toBeCloseTo(8000, 2);
  });
});

describe("el detalle que se le muestra al artista", () => {
  it("solo lista conceptos que realmente se le descuentan", () => {
    const r = calcularBordereau({ recaudadoBonos: 100000 });
    expect(r.artista.detalle).toHaveLength(1);
    expect(r.artista.detalle[0].concepto).toContain("70%");
  });

  it("suma una linea por cada descuento aplicado", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      ventasExternas: [{ bruto: 20000, comision: 0, quienCobro: "ARTISTA" }],
      gastos: [{ monto: 10000, esCompartido: true }],
    });
    expect(r.artista.detalle.map((l) => l.concepto)).toEqual([
      "Le corresponde (70% de lo recaudado)",
      "Gastos compartidos (su parte)",
      "Ya cobrado en ventas externas",
    ]);
  });

  it("el detalle suma exactamente lo que se transfiere", () => {
    const r = calcularBordereau({
      recaudadoBonos: 100000,
      ventasExternas: [{ bruto: 20000, comision: 2000, quienCobro: "ARTISTA" }],
      gastos: [{ monto: 10000, esCompartido: true }, { monto: 3000, esCompartido: false }],
      subsidioBiblioteca: 1500,
    });
    const suma = r.artista.detalle.reduce((s, l) => s + l.monto, 0);
    expect(suma).toBeCloseTo(r.artista.aTransferir, 2);

    const sumaBayer = r.bayer.detalle.reduce((s, l) => s + l.monto, 0);
    expect(sumaBayer).toBeCloseTo(r.bayer.leQueda, 2);
  });
});
