import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/admin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ eventoId: string }> }
) {
  try {
    const { eventoId } = await params;
    const session = await auth();

    if (!session?.user || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    // Obtener evento con todas las relaciones necesarias
    const evento = await prisma.evento.findUnique({
      where: { id: eventoId },
      include: {
        artistas: {
          include: {
            artista: true,
          },
          orderBy: { orden: "asc" },
        },
        bonos: {
          where: {
            estado: { in: ["PAGADO", "UTILIZADO"] },
          },
          select: {
            id: true,
            precioLista: true,
            precioFinal: true,
            descuentosAplicados: true,
            estado: true,
            fechaCompra: true,
            usuario: {
              select: {
                name: true,
                email: true,
                nivel: true,
              },
            },
          },
        },
        ventasExternas: {
          orderBy: { createdAt: "desc" },
        },
        gastos: {
          orderBy: { createdAt: "asc" },
        },
        objetivos: {
          include: {
            objetivo: true,
          },
        },
      },
    });

    if (!evento) {
      return NextResponse.json(
        { error: "Evento no encontrado" },
        { status: 404 }
      );
    }

    // ---- Ventas externas ----
    // Entran al reparto como cualquier otra entrada del evento. Lo que
    // cambia es quien tiene la plata: si la cobro el artista/productora,
    // se le descuenta al liquidar; si la cobro la biblioteca, ya esta en
    // caja. La comision de la plataforma se resta antes de repartir,
    // porque nunca llego a entrar.
    const totalVentasExternas = evento.ventasExternas.reduce(
      (sum, venta) => sum + venta.cantidad,
      0
    );
    const brutoVentasExternas = evento.ventasExternas.reduce(
      (sum, venta) => sum + venta.precio * venta.cantidad,
      0
    );
    const comisionesPlataforma = evento.ventasExternas.reduce(
      (sum, venta) => sum + (venta.comision || 0),
      0
    );
    const recaudadoVentasExternas = brutoVentasExternas - comisionesPlataforma;

    const netoDeVenta = (v: (typeof evento.ventasExternas)[number]) =>
      v.precio * v.cantidad - (v.comision || 0);

    const externasCobradasPorArtista = evento.ventasExternas
      .filter((v) => v.quienCobro !== "BIBLIOTECA")
      .reduce((sum, v) => sum + netoDeVenta(v), 0);
    const externasCobradasPorBiblioteca = evento.ventasExternas
      .filter((v) => v.quienCobro === "BIBLIOTECA")
      .reduce((sum, v) => sum + netoDeVenta(v), 0);

    // ---- Bonos vendidos por la web ----
    const totalBonos = evento.bonos.length;
    const totalRecaudadoBonos = evento.bonos.reduce(
      (sum, bono) => sum + bono.precioFinal,
      0
    );

    // Descuentos que la biblioteca decidio absorber ella sola. Al artista
    // se le liquida como si esos bonos se hubieran vendido a precio de
    // lista, y la diferencia sale del lado de la biblioteca.
    const subsidioBiblioteca = evento.bonos.reduce((sum, bono) => {
      const detalle = (bono.descuentosAplicados as any)?.descuentos;
      if (!Array.isArray(detalle)) return sum;
      return (
        sum +
        detalle
          .filter((d: any) => d?.quienAsume === "BIBLIOTECA")
          .reduce((s: number, d: any) => s + (Number(d?.monto) || 0), 0)
      );
    }, 0);

    // Total de entradas (para capacidad)
    const totalEntradasVendidas = totalBonos + totalVentasExternas;

    const totalRecaudadoParaDistribuir =
      totalRecaudadoBonos + recaudadoVentasExternas + subsidioBiblioteca;
    const totalRecaudadoGeneral = totalRecaudadoBonos + brutoVentasExternas;

    // Calcular promedio de precio pagado (sobre todas las entradas)
    const precioPromedio = totalEntradasVendidas > 0 ? totalRecaudadoGeneral / totalEntradasVendidas : 0;

    // Analizar descuentos aplicados
    interface DescuentoStats {
      tipo: string;
      nombre: string;
      cantidad: number;
      totalDescuento: number;
      promedioDescuento: number;
    }

    const descuentosMap = new Map<string, DescuentoStats>();

    evento.bonos.forEach((bono) => {
      const descuentos = bono.descuentosAplicados as any;
      if (descuentos && Array.isArray(descuentos.descuentos)) {
        descuentos.descuentos.forEach((desc: any) => {
          const key = `${desc.tipo}-${desc.nombre}`;
          const existing = descuentosMap.get(key);

          if (existing) {
            existing.cantidad += 1;
            existing.totalDescuento += desc.monto;
            existing.promedioDescuento =
              existing.totalDescuento / existing.cantidad;
          } else {
            descuentosMap.set(key, {
              tipo: desc.tipo,
              nombre: desc.nombre,
              cantidad: 1,
              totalDescuento: desc.monto,
              promedioDescuento: desc.monto,
            });
          }
        });
      }
    });

    const descuentosStats = Array.from(descuentosMap.values());

    // Calcular distribución por precio
    interface PrecioStats {
      precio: number;
      cantidad: number;
      porcentaje: number;
      totalRecaudado: number;
    }

    const preciosMap = new Map<number, PrecioStats>();

    evento.bonos.forEach((bono) => {
      const precio = Math.round(bono.precioFinal);
      const existing = preciosMap.get(precio);

      if (existing) {
        existing.cantidad += 1;
        existing.totalRecaudado += bono.precioFinal;
      } else {
        preciosMap.set(precio, {
          precio,
          cantidad: 1,
          porcentaje: 0,
          totalRecaudado: bono.precioFinal,
        });
      }
    });

    // Agregar ventas externas a la distribución de precios
    evento.ventasExternas.forEach((venta) => {
      const precio = Math.round(venta.precio);
      const existing = preciosMap.get(precio);

      if (existing) {
        existing.cantidad += venta.cantidad;
        existing.totalRecaudado += venta.precio * venta.cantidad;
      } else {
        preciosMap.set(precio, {
          precio,
          cantidad: venta.cantidad,
          porcentaje: 0,
          totalRecaudado: venta.precio * venta.cantidad,
        });
      }
    });

    // Calcular porcentajes
    preciosMap.forEach((stats) => {
      stats.porcentaje = totalEntradasVendidas > 0 ? (stats.cantidad / totalEntradasVendidas) * 100 : 0;
    });

    const preciosStats = Array.from(preciosMap.values()).sort(
      (a, b) => b.precio - a.precio
    );

    // Calcular gastos
    const gastosTotal = evento.gastos.reduce(
      (sum, gasto) => sum + gasto.monto,
      0
    );

    const gastosCompartidos = evento.gastos.filter((g) => g.esCompartido);
    const gastosNoCompartidos = evento.gastos.filter((g) => !g.esCompartido);

    // Calcular cuánto de los gastos compartidos paga cada parte
    let gastosCompartidosArtista = 0;
    let gastosCompartidosBayer = 0;

    gastosCompartidos.forEach((gasto) => {
      const porcentajeArtista = gasto.porcentajeArtista || 50;
      const porcentajeBayer = gasto.porcentajeBayer || 50;

      gastosCompartidosArtista += (gasto.monto * porcentajeArtista) / 100;
      gastosCompartidosBayer += (gasto.monto * porcentajeBayer) / 100;
    });

    const gastosNoCompartidosTotal = gastosNoCompartidos.reduce(
      (sum, gasto) => sum + gasto.monto,
      0
    );

    const totalGastosCompartidos = gastosCompartidosArtista + gastosCompartidosBayer;
    const ingresosNetosAntesDistribucion =
      totalRecaudadoParaDistribuir - totalGastosCompartidos;

    // PASO 1: se reparte el total recaudado segun los porcentajes del evento.
    const porcentajeArtista = evento.porcentajeArtista || 70;
    const porcentajeBayer = evento.porcentajeBayer || 30;

    const montoParaArtista = (totalRecaudadoParaDistribuir * porcentajeArtista) / 100;
    const montoParaBayer = (totalRecaudadoParaDistribuir * porcentajeBayer) / 100;

    // PASO 2: cada parte descuenta lo suyo.
    //
    // Los gastos compartidos se descuentan DESPUES del reparto, cada uno con
    // el porcentaje que se le asigno al gasto. Restandolos del pozo antes de
    // repartir, ese porcentaje se perdia: el artista terminaba absorbiendo su
    // porcentaje de reparto (70%) en vez del que figuraba en el gasto.
    const montoFinalArtista =
      montoParaArtista - gastosCompartidosArtista - externasCobradasPorArtista;
    const montoFinalBayer =
      montoParaBayer -
      gastosCompartidosBayer -
      gastosNoCompartidosTotal -
      subsidioBiblioteca;

    // Detalle linea por linea, para mostrarlo como un recibo en vez de
    // un numero final sin explicacion.
    const detalleArtista = [
      {
        concepto: `Le corresponde (${porcentajeArtista}% de lo recaudado)`,
        monto: montoParaArtista,
      },
      ...(gastosCompartidosArtista > 0
        ? [{ concepto: "Gastos compartidos (su parte)", monto: -gastosCompartidosArtista }]
        : []),
      ...(externasCobradasPorArtista > 0
        ? [{ concepto: "Ya cobrado en ventas externas", monto: -externasCobradasPorArtista }]
        : []),
    ];

    const detalleBayer = [
      {
        concepto: `Le corresponde (${porcentajeBayer}% de lo recaudado)`,
        monto: montoParaBayer,
      },
      ...(gastosCompartidosBayer > 0
        ? [{ concepto: "Gastos compartidos (su parte)", monto: -gastosCompartidosBayer }]
        : []),
      ...(gastosNoCompartidosTotal > 0
        ? [{ concepto: "Gastos exclusivos", monto: -gastosNoCompartidosTotal }]
        : []),
      ...(subsidioBiblioteca > 0
        ? [{ concepto: "Descuentos asumidos por la biblioteca", monto: -subsidioBiblioteca }]
        : []),
    ];

    // Get objetivo if exists
    const eventoObjetivo = evento.objetivos[0];
    const objetivo = eventoObjetivo?.objetivo ? {
      id: eventoObjetivo.objetivo.id,
      nombre: eventoObjetivo.objetivo.nombre,
      descripcion: eventoObjetivo.objetivo.descripcion,
      montoActual: eventoObjetivo.objetivo.montoActual,
      montoObjetivo: eventoObjetivo.objetivo.montoObjetivo,
      activo: eventoObjetivo.objetivo.activo,
    } : null;

    // Preparar respuesta del bordereau
    const bordereau = {
      evento: {
        id: evento.id,
        nombre: evento.nombre,
        fecha: evento.fecha,
        ubicacion: evento.ubicacion,
        capacidad: evento.capacidad,
        estado: evento.estado,
      },
      artistas: evento.artistas.map((ea) => ({
        nombre: ea.artista.nombre,
        rol: ea.rol,
      })),
      ventas: {
        totalBonos,
        totalVentasExternas,
        totalEntradas: totalEntradasVendidas,
        capacidad: evento.capacidad,
        porcentajeOcupacion: (totalEntradasVendidas / evento.capacidad) * 100,
        totalRecaudadoGeneral: totalRecaudadoGeneral,
        totalRecaudadoBonos: totalRecaudadoBonos,
        totalRecaudadoVentasExternas: recaudadoVentasExternas,
        brutoVentasExternas,
        comisionesPlataforma,
        externasCobradasPorArtista,
        externasCobradasPorBiblioteca,
        subsidioBiblioteca,
        precioBase: evento.precioBase,
        precioPromedio,
        precioEspecial: evento.precioEspecial,
        esFechaEspecial: evento.esFechaEspecial,
      },
      ventasExternas: evento.ventasExternas.map((venta) => ({
        id: venta.id,
        nombre: venta.nombre,
        apellido: venta.apellido,
        dni: venta.dni,
        precio: venta.precio,
        cantidad: venta.cantidad,
        vendidoPor: venta.vendidoPor,
        utilizado: venta.utilizado,
      })),
      distribucionPrecios: preciosStats,
      descuentos: {
        totalDescuentos: descuentosStats.reduce(
          (sum, d) => sum + d.totalDescuento,
          0
        ),
        detalles: descuentosStats,
      },
      gastos: {
        total: gastosTotal,
        compartidos: {
          total: gastosCompartidos.reduce((sum, g) => sum + g.monto, 0),
          artista: gastosCompartidosArtista,
          bayer: gastosCompartidosBayer,
          detalles: gastosCompartidos.map((g) => ({
            concepto: g.concepto,
            monto: g.monto,
            porcentajeArtista: g.porcentajeArtista,
            porcentajeBayer: g.porcentajeBayer,
            montoArtista: (g.monto * (g.porcentajeArtista || 50)) / 100,
            montoBayer: (g.monto * (g.porcentajeBayer || 50)) / 100,
            proveedor: g.proveedor,
            pagado: g.pagado,
          })),
        },
        noCompartidos: {
          total: gastosNoCompartidosTotal,
          detalles: gastosNoCompartidos.map((g) => ({
            concepto: g.concepto,
            monto: g.monto,
            descripcion: g.descripcion,
            proveedor: g.proveedor,
            pagado: g.pagado,
          })),
        },
      },
      distribucion: {
        porcentajes: {
          artista: porcentajeArtista,
          bayer: porcentajeBayer,
        },
        ingresosNetos: ingresosNetosAntesDistribucion,
        artista: {
          porcentajeIngresos: porcentajeArtista,
          montoIngresos: montoParaArtista,
          ventasExternasYaCobradas: externasCobradasPorArtista,
          detalle: detalleArtista,
          montoFinal: montoFinalArtista,
        },
        bayer: {
          porcentajeIngresos: porcentajeBayer,
          montoIngresos: montoParaBayer,
          gastosExclusivos: gastosNoCompartidosTotal,
          subsidioDescuentos: subsidioBiblioteca,
          ventasExternasEnCaja: externasCobradasPorBiblioteca,
          detalle: detalleBayer,
          montoFinal: montoFinalBayer,
        },
        gastosCompartidosTotal: totalGastosCompartidos,
      },
      objetivo,
      generadoEn: new Date().toISOString(),
    };

    return NextResponse.json(bordereau);
  } catch (error: any) {
    console.error("Error calculando bordereau:", error);
    return NextResponse.json(
      { error: "Error al calcular bordereau" },
      { status: 500 }
    );
  }
}
