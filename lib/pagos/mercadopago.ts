import { MercadoPagoConfig, Payment, Preference } from "mercadopago";
import { getMercadoPagoAccessToken } from "@/lib/config";
import type { Consulta, Pasarela } from "./tipos";

export async function clienteMercadoPago() {
  return new MercadoPagoConfig({ accessToken: await getMercadoPagoAccessToken() });
}

export function consultaDesdeMercadoPago(p: any): Consulta {
  const crudo = String(p.status);
  const estado =
    crudo === "approved" ? "APROBADO" : ["rejected", "cancelled"].includes(crudo) ? "RECHAZADO" : "PENDIENTE";
  const comision = (p.fee_details ?? []).reduce((s: number, f: any) => s + (Number(f.amount) || 0), 0);
  return {
    estado,
    crudo,
    pagoId: String(p.id),
    monto: p.transaction_amount,
    metodo: p.payment_type_id,
    comision: comision > 0 ? comision : undefined,
  };
}

export const mercadopago: Pasarela = {
  id: "MERCADOPAGO",
  nombre: "Mercado Pago",

  async configurada() {
    return Boolean(await getMercadoPagoAccessToken());
  },

  async crearCobro(d) {
    const res = await new Preference(await clienteMercadoPago()).create({
      body: {
        items: [{ id: d.ordenId, title: d.titulo, quantity: 1, unit_price: d.monto, currency_id: "ARS" }],
        payer: d.email ? { email: d.email, name: d.nombre || undefined } : undefined,
        back_urls: { success: d.urlExito, failure: d.urlError, pending: d.urlPendiente },
        auto_return: "approved",
        notification_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/pagos/webhook`,
        external_reference: d.ordenId,
        metadata: { orden_id: d.ordenId },
        expires: true,
        expiration_date_to: d.venceEn.toISOString(),
        statement_descriptor: "LA BAYER EXPERIMENTAL",
      },
    });
    if (!res.id || !res.init_point) throw new Error("Mercado Pago no devolvio el link de pago");
    return { proveedorOrdenId: res.id, checkoutUrl: res.init_point };
  },

  async consultar(orden, pagoId) {
    const payment = new Payment(await clienteMercadoPago());
    if (pagoId) {
      const p = await payment.get({ id: pagoId });
      if (p.external_reference !== orden.id) return { estado: "PENDIENTE", crudo: "pago de otra orden" };
      return consultaDesdeMercadoPago(p);
    }
    const { results = [] } = await payment.search({ options: { external_reference: orden.id } });
    const elegido = results.find((p) => p.status === "approved") ?? results[results.length - 1];
    return elegido ? consultaDesdeMercadoPago(elegido) : { estado: "PENDIENTE", crudo: "sin pagos" };
  },
};
