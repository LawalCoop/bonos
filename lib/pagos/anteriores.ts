/**
 * Pagos de Mercado Pago creados antes de que existieran las ordenes: sus
 * links pueden seguir abiertos cuando se publique esta version.
 */
import { prisma } from "@/lib/prisma";
import { acreditar } from "./ordenes";

export async function acreditarPagoAnterior(p: any) {
  if (p.status !== "approved") return;
  const pagoId = String(p.id);
  const clave = { proveedor: "MERCADOPAGO", proveedorPagoId: pagoId };
  if (await prisma.pago.findUnique({ where: { proveedor_proveedorPagoId: clave } })) return;

  const meta = p.metadata ?? {};
  const eventoId: string | undefined = meta.evento_id || meta.eventoId;
  const monto: number = p.transaction_amount || 0;

  // Venta en puerta vieja: los bonos ya existian como PENDIENTE.
  if (meta.bonos && eventoId) {
    const ids = String(meta.bonos).split(",");
    await prisma.$transaction(async (tx) => {
      const pago = await tx.pago.create({
        data: { ...clave, canal: "PUERTA", monto, estado: "APPROVED", metodoPago: p.payment_type_id, eventoId },
      });
      await tx.bono.updateMany({
        where: { id: { in: ids }, estado: "PENDIENTE" },
        data: { estado: "PAGADO", pagoId: pago.id },
      });
      await tx.evento.update({ where: { id: eventoId }, data: { totalRecaudado: { increment: monto } } });
    });
    return;
  }

  const usuarioId: string | undefined = meta.user_id || meta.userId;
  if (!usuarioId || !eventoId) {
    console.error(`Pago ${pagoId} sin datos para acreditar`, meta);
    return;
  }

  let descuentos = [];
  try {
    descuentos = JSON.parse(meta.descuentos || "[]");
  } catch {
    console.error(`Pago ${pagoId}: descuentos ilegibles`);
  }
  const evento = await prisma.evento.findUniqueOrThrow({ where: { id: eventoId } });
  // skipDuplicates: el aviso puede llegar dos veces a la vez.
  const id = `mp-${pagoId}`;
  await prisma.orden.createMany({
    skipDuplicates: true,
    data: {
      id,
      proveedor: "MERCADOPAGO",
      eventoId,
      usuarioId,
      cantidad: parseInt(meta.cantidad || "1", 10),
      monto,
      precioLista: evento.esFechaEspecial ? evento.precioEspecial ?? evento.precioBase : evento.precioBase,
      descuentos,
    },
  });
  await acreditar(id, { pagoId, monto, metodo: p.payment_type_id });
}
