/**
 * Checkout de BPN Pagos (plataforma Geopagos).
 * https://developers.bpnpagos.com.ar/page/checkout
 */
import { aCentavos, consultaDesdeBpn } from "./reglas";
import type { Pasarela } from "./tipos";

const ENTORNOS = {
  pruebas: {
    api: "https://api-mpos-bn.stg.geopagos.io",
    auth: "https://auth.stg.geopagos.io",
  },
  produccion: {
    api: "https://api.bpnpagos.com.ar",
    auth: "https://auth.prd.geopagos.io",
  },
};

// Sin BPN_ENTORNO=produccion no se cobra plata real.
function urls() {
  const base = ENTORNOS[process.env.BPN_ENTORNO === "produccion" ? "produccion" : "pruebas"];
  return {
    api: process.env.BPN_API_URL || base.api,
    auth: process.env.BPN_AUTH_URL || base.auth,
  };
}

async function pedir(url: string, init: RequestInit): Promise<any> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  const texto = await res.text();
  if (!res.ok) {
    throw new Error(`BPN respondio ${res.status}: ${texto.slice(0, 500)}`);
  }
  return JSON.parse(texto);
}

async function token(): Promise<string> {
  // Se pide cada vez: la documentacion se contradice sobre cuanto dura.
  const data = await pedir(`${urls().auth}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "client_credentials",
      client_id: process.env.BPN_CLIENT_ID,
      client_secret: process.env.BPN_CLIENT_SECRET,
      scope: "*",
    }),
  });
  if (!data.access_token) throw new Error("BPN no devolvio un token");
  return data.access_token;
}

async function api(ruta: string, init: RequestInit = {}) {
  return pedir(`${urls().api}${ruta}`, {
    ...init,
    headers: {
      "Content-Type": "application/vnd.api+json",
      Accept: "application/vnd.api+json",
      Authorization: `Bearer ${await token()}`,
    },
  });
}

export const bpn: Pasarela = {
  id: "BPN",
  nombre: "BPN Pagos",

  async configurada() {
    return Boolean(process.env.BPN_CLIENT_ID && process.env.BPN_CLIENT_SECRET);
  },

  async crearCobro(d) {
    const res = await api("/api/v2/orders", {
      method: "POST",
      body: JSON.stringify({
        data: {
          attributes: {
            currency: "032",
            items: [
              {
                id: 1,
                name: d.titulo,
                unitPrice: { currency: "032", amount: aCentavos(d.monto) },
                quantity: 1,
              },
            ],
            redirect_urls: { success: d.urlExito, failed: d.urlError },
            webhookUrl: `${process.env.NEXT_PUBLIC_APP_URL}/api/pagos/webhook/bpn?orden=${d.ordenId}`,
            expireLimitMinutes: d.minutos,
          },
        },
      }),
    });

    // La documentacion no muestra la respuesta completa de la creacion.
    const atributos = res.data?.attributes ?? {};
    const uuid = atributos.uuid ?? res.data?.id ?? res.data?.uuid;
    const checkoutUrl = res.data?.links?.checkout ?? atributos.links?.checkout;
    if (!uuid || !checkoutUrl) {
      throw new Error(`Respuesta inesperada de BPN: ${JSON.stringify(res).slice(0, 500)}`);
    }
    return {
      proveedorOrdenId: String(uuid),
      proveedorNumero: atributos.orderNumber,
      checkoutUrl,
    };
  },

  async consultar(orden) {
    if (!orden.proveedorOrdenId) return { estado: "PENDIENTE", crudo: "sin orden en BPN" };
    const res = await api(`/api/v2/orders/${encodeURIComponent(orden.proveedorOrdenId)}`);
    return consultaDesdeBpn(res.data?.attributes);
  },
};
