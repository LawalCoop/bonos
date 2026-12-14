/** Ciclo de vida de una venta: orden -> confirmacion -> pago y bonos. */
import { randomUUID } from "crypto";
import QRCode from "qrcode";
import { Prisma, type Orden } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calcularDescuentos } from "@/lib/descuentos";
import { PUNTOS, calcularNivel } from "@/lib/constants";
import { elegirPasarela, pasarela } from "./pasarelas";
import { cantidadValida, montoInsuficiente } from "./reglas";
import { ErrorDePago, esPasarela, type Canal, type Proveedor } from "./tipos";

const MINUTOS_PARA_PAGAR = 15;
const TRANSACCION = { maxWait: 10_000, timeout: 20_000 };

export interface NuevaVenta {
  eventoId: string;
  cantidad: unknown;
  canal: Canal;
  usuarioId?: string | null;
  email?: string | null;
  nombre?: string | null;
  telefono?: string | null;
  creadaPor?: string;
}

async function prepararOrden(venta: NuevaVenta, proveedor: Proveedor, venceEn: Date | null) {
  const cantidad = cantidadValida(venta.cantidad, venta.canal === "WEB" ? 10 : 100);
  if (!cantidad) throw new ErrorDePago("Cantidad inválida");

  const evento = await prisma.evento.findUnique({ where: { id: venta.eventoId } });
  if (!evento) throw new ErrorDePago("Evento no encontrado", 404);

  const calculo = await calcularDescuentos(evento.id, venta.usuarioId || undefined, cantidad);
  const data = {
    proveedor,
    canal: venta.canal,
    eventoId: evento.id,
    usuarioId: venta.usuarioId || null,
    email: venta.email || null,
    nombre: venta.nombre || null,
    telefono: venta.telefono || null,
    creadaPor: venta.creadaPor,
    cantidad,
    monto: Math.round(calculo.precioFinal * 100) / 100,
    precioLista: calculo.precioBase,
    descuentos: calculo.descuentos as unknown as Prisma.InputJsonValue,
    venceEn,
  };

  // La puerta y las cargas manuales las decide una persona en el lugar.
  if (venta.canal !== "WEB") {
    return { evento, orden: await prisma.orden.create({ data }) };
  }

  if (["CANCELADO", "FINALIZADO"].includes(evento.estado)) {
    throw new ErrorDePago("Este evento ya no está a la venta", 409);
  }

  const orden = await prisma.$transaction(async (tx) => {
    // Bloquea el evento para que dos compras no tomen el mismo lugar.
    await tx.$queryRaw`SELECT "id" FROM "Evento" WHERE "id" = ${evento.id} FOR UPDATE`;
    const bonos = await tx.bono.count({
      where: { eventoId: evento.id, estado: { in: ["PAGADO", "UTILIZADO"] } },
    });
    const externas = await tx.ventaExterna.aggregate({
      where: { eventoId: evento.id },
      _sum: { cantidad: true },
    });
    const reservadas = await tx.orden.aggregate({
      where: { eventoId: evento.id, estado: "PENDIENTE", venceEn: { gt: new Date() } },
      _sum: { cantidad: true },
    });
    const libres =
      evento.capacidad - bonos - (externas._sum.cantidad ?? 0) - (reservadas._sum.cantidad ?? 0);
    if (cantidad > libres) {
      throw new ErrorDePago(libres > 0 ? `Quedan solo ${libres} lugares` : "No quedan lugares", 409);
    }
    return tx.orden.create({ data });
  }, TRANSACCION);

  return { evento, orden };
}

/** Crea la orden y el link de pago en la pasarela. */
export async function crearOrdenOnline(venta: NuevaVenta, medio?: string) {
  const elegida = await elegirPasarela(medio);
  const venceEn = new Date(Date.now() + MINUTOS_PARA_PAGAR * 60_000);
  const { evento, orden } = await prepararOrden(venta, elegida.id, venceEn);
  const app = process.env.NEXT_PUBLIC_APP_URL;
  const vuelta = (pagina: string) =>
    venta.canal === "PUERTA" ? `${app}/admin/ingreso` : `${app}/pago/${pagina}?orden=${orden.id}`;

  // 100% de descuento: no hay nada que cobrar.
  if (orden.monto <= 0) {
    await acreditar(orden.id, { pagoId: orden.id, monto: 0, metodo: "sin cargo" });
    return { orden, checkoutUrl: vuelta("exito") };
  }

  try {
    const cobro = await elegida.crearCobro({
      ordenId: orden.id,
      titulo: `${cantidadTexto(orden.cantidad)} - ${evento.nombre}`,
      monto: orden.monto,
      email: orden.email,
      nombre: orden.nombre,
      venceEn,
      minutos: MINUTOS_PARA_PAGAR,
      urlExito: vuelta("exito"),
      urlError: vuelta("error"),
      urlPendiente: vuelta("pendiente"),
    });
    await prisma.orden.update({ where: { id: orden.id }, data: cobro });
    return { orden, checkoutUrl: cobro.checkoutUrl };
  } catch (error) {
    console.error(`Error creando el cobro de la orden ${orden.id}:`, error);
    await prisma.orden.update({
      where: { id: orden.id },
      data: { estado: "ERROR", nota: error instanceof Error ? error.message : String(error) },
    });
    throw new ErrorDePago("No pudimos conectar con el medio de pago. Probá de nuevo.", 502);
  }
}

const cantidadTexto = (n: number) => `${n} bono${n > 1 ? "s" : ""}`;

/** Venta ya cobrada fuera de la web: efectivo, transferencia u otro. */
export async function registrarVentaCobrada(venta: NuevaVenta, proveedor: Proveedor, metodo?: string) {
  const { orden } = await prepararOrden(venta, proveedor, null);
  const resultado = await acreditar(orden.id, { pagoId: orden.id, monto: orden.monto, metodo });
  return { orden, bonos: resultado.bonos };
}

export interface DatosPago {
  pagoId: string;
  monto?: number;
  metodo?: string;
  comision?: number;
}

/**
 * Registra el pago y emite los bonos. Es seguro llamarla varias veces: el
 * webhook, la pagina de vuelta y el admin pueden llegar al mismo tiempo.
 */
export async function acreditar(ordenId: string, datos: DatosPago) {
  const orden = await prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });
  const clave = { proveedor: orden.proveedor, proveedorPagoId: datos.pagoId };
  const monto = datos.monto ?? orden.monto;

  if (montoInsuficiente(monto, orden.monto)) {
    await prisma.orden.updateMany({
      where: { id: orden.id, estado: { notIn: ["APROBADA", "DEVUELTA"] } },
      data: { estado: "REVISION", nota: `Se cobró ${monto} y la orden era de ${orden.monto}` },
    });
    return { bonos: [] };
  }

  let comision = datos.comision;
  let comisionEstimada = false;
  if (comision === undefined && orden.proveedor === "BPN") {
    const config = await prisma.configuracion.findFirst({ select: { bpnComisionPorcentaje: true } });
    if (config?.bpnComisionPorcentaje) {
      comision = (monto * config.bpnComisionPorcentaje) / 100;
      comisionEstimada = true;
    }
  }

  const nuevos = await Promise.all(
    Array.from({ length: orden.cantidad }, async () => {
      const codigo = `BONO-${randomUUID()}`;
      const qrCode = await QRCode.toDataURL(codigo, { errorCorrectionLevel: "H", margin: 1, width: 300 });
      return { codigo, qrCode };
    })
  );

  const datosPago = {
    ...clave,
    canal: orden.canal,
    monto,
    metodoPago: datos.metodo,
    comision,
    comisionEstimada,
    usuarioId: orden.usuarioId,
    eventoId: orden.eventoId,
    ordenId: orden.id,
  };

  let acreditada = false;
  try {
    await prisma.$transaction(async (tx) => {
      const tomada = await tx.orden.updateMany({
        where: { id: orden.id, estado: { notIn: ["APROBADA", "DEVUELTA"] } },
        data: { estado: "APROBADA", nota: null },
      });

      if (tomada.count === 0) {
        // La orden ya estaba cobrada: si es OTRO pago, hay que devolverlo.
        const existe = await tx.pago.findUnique({ where: { proveedor_proveedorPagoId: clave } });
        if (!existe) await tx.pago.create({ data: { ...datosPago, estado: "DUPLICADO" } });
        return;
      }

      const pago = await tx.pago.create({ data: { ...datosPago, estado: "APPROVED" } });
      await tx.bono.createMany({
        data: nuevos.map((n) => ({
          ...n,
          eventoId: orden.eventoId,
          usuarioId: orden.usuarioId,
          precioLista: orden.precioLista,
          precioFinal: monto / orden.cantidad,
          descuentosAplicados: { descuentos: orden.descuentos },
          estado: "PAGADO",
          pagoId: pago.id,
        })),
      });
      await tx.evento.update({
        where: { id: orden.eventoId },
        data: { totalRecaudado: { increment: monto } },
      });
      if (orden.usuarioId && orden.canal !== "MANUAL") {
        await sumarHistorial(tx, orden.usuarioId, orden.eventoId, orden.cantidad);
      }
      acreditada = true;
    }, TRANSACCION);
  } catch (error) {
    // Dos confirmaciones del mismo pago a la vez: gano la otra.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
  }

  if (!acreditada) return { bonos: [] };
  await enviarBonos(orden, nuevos, monto);
  return { bonos: nuevos };
}

async function sumarHistorial(
  tx: Prisma.TransactionClient,
  usuarioId: string,
  eventoId: string,
  cantidad: number
) {
  const artistas = await tx.eventoArtista.findMany({ where: { eventoId }, select: { artistaId: true } });
  const ahora = new Date();
  for (const { artistaId } of artistas) {
    await tx.usuarioArtista.upsert({
      where: { usuarioId_artistaId: { usuarioId, artistaId } },
      update: { vecesVisto: { increment: 1 }, ultimaVez: ahora },
      create: { usuarioId, artistaId, vecesVisto: 1, primeraVez: ahora, ultimaVez: ahora },
    });
  }
  const { puntos } = await tx.user.update({
    where: { id: usuarioId },
    data: { puntos: { increment: PUNTOS.ASISTIR_EVENTO * cantidad } },
    select: { puntos: true },
  });
  await tx.user.update({ where: { id: usuarioId }, data: { nivel: calcularNivel(puntos) } });
}

async function enviarBonos(orden: Orden, bonos: { codigo: string; qrCode: string }[], monto: number) {
  try {
    const usuario = orden.usuarioId
      ? await prisma.user.findUnique({ where: { id: orden.usuarioId } })
      : null;
    const to = orden.email || usuario?.email;
    if (!to) return;
    const evento = await prisma.evento.findUniqueOrThrow({ where: { id: orden.eventoId } });
    const { enviarBonoEmail } = await import("@/lib/email");
    await enviarBonoEmail({
      to,
      nombreUsuario: orden.nombre || usuario?.name || usuario?.nombre || "Amigue",
      bonos,
      evento,
      precioFinal: monto,
      descuentos: orden.descuentos as any,
    });
  } catch (error) {
    // El pago ya esta registrado: un email caido no lo deshace.
    console.error(`Error enviando los bonos de la orden ${orden.id}:`, error);
  }
}

/** Le pregunta a la pasarela como quedo una orden y actua en consecuencia. */
export async function verificarOrden(ordenId: string, pagoId?: string) {
  const orden = await prisma.orden.findUnique({ where: { id: ordenId } });
  if (!orden) return null;
  const releer = () => prisma.orden.findUniqueOrThrow({ where: { id: ordenId } });

  if (!esPasarela(orden.proveedor) || orden.estado === "DEVUELTA") return orden;
  if (orden.estado === "APROBADA" && !pagoId) return orden;

  const consulta = await pasarela(orden.proveedor).consultar(orden, pagoId);

  await prisma.orden.update({ where: { id: orden.id }, data: { estadoProveedor: consulta.crudo } });

  if (consulta.estado === "APROBADO" && consulta.pagoId) {
    await acreditar(orden.id, { ...consulta, pagoId: consulta.pagoId });
  } else if (orden.estado === "PENDIENTE" || orden.estado === "VENCIDA") {
    const vencida = orden.venceEn !== null && orden.venceEn < new Date();
    const estado = consulta.estado === "RECHAZADO" ? "RECHAZADA" : vencida ? "VENCIDA" : "PENDIENTE";
    await prisma.orden.updateMany({
      where: { id: orden.id, estado: { in: ["PENDIENTE", "VENCIDA"] } },
      data: { estado },
    });
  }
  return releer();
}

/**
 * Marca un pago como devuelto. NO mueve plata: la devolucion se hace en el
 * panel de la pasarela (o en mano) y aca se deja registrada.
 */
export async function anularPago(pagoId: string, adminId: string, motivo: string) {
  return prisma.$transaction(async (tx) => {
    const previo = await tx.pago.findUnique({ where: { id: pagoId }, include: { bonos: true } });
    if (!previo) throw new ErrorDePago("Pago no encontrado", 404);

    const tomado = await tx.pago.updateMany({
      where: { id: pagoId, estado: { in: ["APPROVED", "DUPLICADO"] } },
      data: { estado: "DEVUELTO", devueltoEn: new Date(), devueltoPor: adminId, devueltoMotivo: motivo },
    });
    if (tomado.count === 0) throw new ErrorDePago("Ese pago ya está devuelto o no se puede devolver", 409);

    // Un duplicado no genero bonos ni recaudacion.
    if (previo.estado === "DUPLICADO") return { cancelados: 0, yaUsados: 0 };

    const cancelados = await tx.bono.updateMany({
      where: { pagoId, estado: "PAGADO" },
      data: { estado: "CANCELADO" },
    });
    const yaUsados = previo.bonos.filter((b) => b.estado === "UTILIZADO").length;
    const eventoId = previo.eventoId ?? previo.bonos[0]?.eventoId;

    if (eventoId) {
      await tx.evento.update({
        where: { id: eventoId },
        data: { totalRecaudado: { decrement: previo.monto } },
      });
    }
    if (previo.ordenId) {
      await tx.orden.update({ where: { id: previo.ordenId }, data: { estado: "DEVUELTA" } });
    }
    if (previo.usuarioId && previo.canal !== "MANUAL" && eventoId) {
      const usuario = await tx.user.findUnique({ where: { id: previo.usuarioId } });
      if (usuario) {
        const puntos = Math.max(0, usuario.puntos - PUNTOS.ASISTIR_EVENTO * previo.bonos.length);
        await tx.user.update({ where: { id: usuario.id }, data: { puntos, nivel: calcularNivel(puntos) } });
      }
      await tx.usuarioArtista.updateMany({
        where: {
          usuarioId: previo.usuarioId,
          vecesVisto: { gt: 0 },
          artista: { eventos: { some: { eventoId } } },
        },
        data: { vecesVisto: { decrement: 1 } },
      });
    }
    return { cancelados: cancelados.count, yaUsados };
  }, TRANSACCION);
}
