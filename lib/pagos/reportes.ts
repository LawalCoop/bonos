import { prisma } from "@/lib/prisma";
import { rangoFechas, type Filtros } from "./resumen";

export async function buscarPagos(f: Filtros) {
  const pagos = await prisma.pago.findMany({
    where: {
      createdAt: rangoFechas(f),
      eventoId: f.evento || undefined,
      proveedor: f.proveedor || undefined,
      canal: f.canal || undefined,
      estado: f.estado || undefined,
    },
    orderBy: { createdAt: "desc" },
    include: {
      orden: { select: { email: true, nombre: true, cantidad: true, estadoProveedor: true } },
      _count: { select: { bonos: true } },
    },
  });

  const ids = (lista: (string | null)[]) => [...new Set(lista.filter((x): x is string => !!x))];
  const [eventos, usuarios] = await Promise.all([
    prisma.evento.findMany({
      where: { id: { in: ids(pagos.map((p) => p.eventoId)) } },
      select: { id: true, nombre: true },
    }),
    prisma.user.findMany({
      where: { id: { in: ids(pagos.map((p) => p.usuarioId)) } },
      select: { id: true, name: true, email: true },
    }),
  ]);
  const nombreEvento = new Map(eventos.map((e) => [e.id, e.nombre]));
  const porUsuario = new Map(usuarios.map((u) => [u.id, u]));

  return pagos.map((p) => {
    const usuario = p.usuarioId ? porUsuario.get(p.usuarioId) : undefined;
    return {
      ...p,
      evento: (p.eventoId && nombreEvento.get(p.eventoId)) || "Sin evento",
      entradas: p._count.bonos,
      comprador: p.orden?.nombre || usuario?.name || "",
      email: p.orden?.email || usuario?.email || "",
    };
  });
}

/** Ordenes que no terminaron en cobro, con los mismos filtros. */
export async function buscarOrdenesSinCompletar(f: Filtros) {
  return prisma.orden.findMany({
    where: {
      createdAt: rangoFechas(f),
      eventoId: f.evento || undefined,
      proveedor: f.proveedor || undefined,
      canal: f.canal || undefined,
      estado: { in: ["PENDIENTE", "VENCIDA", "RECHAZADA", "REVISION", "ERROR"] },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { evento: { select: { nombre: true } } },
  });
}

/** Conversion de la venta web y entradas viejas que no tienen registro de pago. */
export async function indicadores(f: Filtros) {
  const base = { createdAt: rangoFechas(f), eventoId: f.evento || undefined };
  const [iniciadas, pagadas, sinRegistro] = await Promise.all([
    prisma.orden.count({ where: { ...base, canal: "WEB" } }),
    prisma.orden.count({ where: { ...base, canal: "WEB", estado: { in: ["APROBADA", "DEVUELTA"] } } }),
    prisma.bono.count({ where: { ...base, pagoId: null, estado: { in: ["PAGADO", "UTILIZADO"] } } }),
  ]);
  return { iniciadas, pagadas, sinRegistro };
}
