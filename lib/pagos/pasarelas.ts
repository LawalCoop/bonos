import { prisma } from "@/lib/prisma";
import { bpn } from "./bpn";
import { mercadopago } from "./mercadopago";
import { ErrorDePago, type Pasarela, type PasarelaId } from "./tipos";

const TODAS: Record<PasarelaId, Pasarela> = { MERCADOPAGO: mercadopago, BPN: bpn };

export const pasarela = (id: PasarelaId) => TODAS[id];

/** Estado de cada pasarela. Lee la base sin cache: el admin la cambia y espera verlo ya. */
export async function estadoPasarelas() {
  const config = await prisma.configuracion.findFirst({
    select: { mercadoPagoActivo: true, bpnActivo: true },
  });
  const activa: Record<PasarelaId, boolean> = {
    MERCADOPAGO: config?.mercadoPagoActivo ?? true,
    BPN: config?.bpnActivo ?? true,
  };
  return Promise.all(
    Object.values(TODAS).map(async (p) => ({
      id: p.id,
      nombre: p.nombre,
      activa: activa[p.id],
      configurada: await p.configurada(),
    }))
  );
}

export async function pasarelasDisponibles() {
  return (await estadoPasarelas())
    .filter((p) => p.activa && p.configurada)
    .map(({ id, nombre }) => ({ id, nombre }));
}

export async function elegirPasarela(pedida?: string): Promise<Pasarela> {
  const disponibles = await pasarelasDisponibles();
  const elegida = pedida ? disponibles.find((p) => p.id === pedida) : disponibles[0];
  if (!elegida) throw new ErrorDePago("Ese medio de pago no está disponible", 409);
  return TODAS[elegida.id];
}
