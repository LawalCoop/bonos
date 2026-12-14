import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DevolverPago, VerificarOrden } from "@/components/admin/pagos-acciones";
import { buscarOrdenesSinCompletar, buscarPagos, indicadores } from "@/lib/pagos/reportes";
import { resumir, type Corte, type Filtros } from "@/lib/pagos/resumen";
import { NOMBRES_PROVEEDOR } from "@/lib/pagos/tipos";

export const dynamic = "force-dynamic";

const POR_PAGINA = 50;
const ESTADOS: Record<string, string> = { APPROVED: "Cobrado", DEVUELTO: "Devuelto", DUPLICADO: "Duplicado" };
const CANALES: Record<string, string> = { WEB: "Web", PUERTA: "Puerta", MANUAL: "Carga manual" };

const pesos = (n: number) => `$${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
const fecha = (d: Date) =>
  d.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
const medio = (id: string) => NOMBRES_PROVEEDOR[id] ?? id;

function Cortes({ titulo, filas, nombre }: { titulo: string; filas: Corte[]; nombre?: (c: string) => string }) {
  const maximo = Math.max(1, ...filas.map((f) => f.cobrado));
  return (
    <Card>
      <CardHeader className="p-4">
        <CardTitle className="text-base">{titulo}</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-0 space-y-3 max-h-80 overflow-y-auto">
        {filas.length === 0 && <p className="text-sm text-muted-foreground">Sin cobros</p>}
        {filas.map((f) => (
          <div key={f.clave}>
            <div className="flex justify-between gap-2 text-sm">
              <span className="truncate">{nombre ? nombre(f.clave) : f.clave}</span>
              <span className="font-medium whitespace-nowrap">{pesos(f.cobrado)}</span>
            </div>
            <div className="h-2 rounded bg-muted mt-1">
              <div className="h-2 rounded bg-primary" style={{ width: `${(f.cobrado / maximo) * 100}%` }} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {f.operaciones} cobros · {f.entradas} entradas
              {f.comisiones > 0 && ` · comisiones ${pesos(f.comisiones)}`}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function Filtro({
  nombre,
  etiqueta,
  valor,
  opciones,
}: {
  nombre: string;
  etiqueta: string;
  valor?: string;
  opciones: [string, string][];
}) {
  return (
    <label className="text-xs text-muted-foreground flex flex-col gap-1">
      {etiqueta}
      <select name={nombre} defaultValue={valor ?? ""} className="h-9 rounded-md border bg-background px-2 text-sm text-foreground">
        <option value="">Todos</option>
        {opciones.map(([v, texto]) => (
          <option key={v} value={v}>
            {texto}
          </option>
        ))}
      </select>
    </label>
  );
}

export default async function AdminPagosPage({
  searchParams,
}: {
  searchParams: Promise<Filtros & { pagina?: string }>;
}) {
  await requireAdmin();
  const { pagina: paginaPedida, ...filtros } = await searchParams;

  const [pagos, ordenes, datos, eventos] = await Promise.all([
    buscarPagos(filtros),
    buscarOrdenesSinCompletar(filtros),
    indicadores(filtros),
    prisma.evento.findMany({ select: { id: true, nombre: true }, orderBy: { fecha: "desc" } }),
  ]);
  const r = resumir(pagos);

  const paginas = Math.max(1, Math.ceil(pagos.length / POR_PAGINA));
  const pagina = Math.min(paginas, Math.max(1, Number(paginaPedida) || 1));
  const visibles = pagos.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const query = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v) as [string, string][]);
  const enlace = (n: number) => `/admin/pagos?${new URLSearchParams([...query, ["pagina", String(n)]])}`;

  const tarjetas = [
    ["Cobrado", pesos(r.cobrado), `${r.operaciones} cobros`],
    ["Comisiones", pesos(r.comisiones), "de las pasarelas"],
    ["Neto", pesos(r.neto), "cobrado menos comisiones"],
    ["Entradas", r.entradas.toLocaleString("es-AR"), `ticket promedio ${pesos(r.ticketPromedio)}`],
    ["Devuelto", pesos(r.devuelto), r.duplicados ? `${r.duplicados} pago(s) duplicado(s) por devolver` : "sin duplicados"],
    [
      "Compras web completadas",
      datos.iniciadas ? `${Math.round((datos.pagadas / datos.iniciadas) * 100)}%` : "—",
      `${datos.pagadas} de ${datos.iniciadas} iniciadas`,
    ],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-bold">Pagos</h1>
        <div className="flex gap-2">
          <VerificarOrden />
          <Button asChild variant="outline" size="sm">
            <a href={`/api/admin/pagos/exportar?${query}`}>Descargar CSV</a>
          </Button>
        </div>
      </div>

      <form className="flex flex-wrap items-end gap-3">
        {(["desde", "hasta"] as const).map((campo) => (
          <label key={campo} className="text-xs text-muted-foreground flex flex-col gap-1 capitalize">
            {campo}
            <input type="date" name={campo} defaultValue={filtros[campo]} className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" />
          </label>
        ))}
        <Filtro nombre="evento" etiqueta="Evento" valor={filtros.evento} opciones={eventos.map((e) => [e.id, e.nombre])} />
        <Filtro nombre="proveedor" etiqueta="Medio" valor={filtros.proveedor} opciones={Object.entries(NOMBRES_PROVEEDOR)} />
        <Filtro nombre="canal" etiqueta="Canal" valor={filtros.canal} opciones={Object.entries(CANALES)} />
        <Filtro nombre="estado" etiqueta="Estado del pago" valor={filtros.estado} opciones={Object.entries(ESTADOS)} />
        <Button type="submit" size="sm">Filtrar</Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/admin/pagos">Limpiar</Link>
        </Button>
      </form>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {tarjetas.map(([titulo, valor, detalle]) => (
          <Card key={titulo}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{titulo}</p>
              <p className="text-xl md:text-2xl font-bold">{valor}</p>
              <p className="text-xs text-muted-foreground">{detalle}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Cortes titulo="Por medio de pago" filas={r.porMedio} nombre={medio} />
        <Cortes titulo="Por evento" filas={r.porEvento} />
        <Cortes titulo="Por día" filas={r.porDia} nombre={(d) => d.split("-").reverse().join("/")} />
      </div>

      {datos.sinRegistro > 0 && (
        <p className="text-sm text-muted-foreground">
          Hay {datos.sinRegistro} bono(s) pagados sin registro de pago (ventas anteriores a esta pantalla). No suman acá, sí en el bordereau.
        </p>
      )}

      {ordenes.length > 0 && (
        <Card>
          <CardHeader className="p-4">
            <CardTitle className="text-base">Órdenes sin completar (últimas {ordenes.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Evento</TableHead>
                  <TableHead>Comprador</TableHead>
                  <TableHead>Medio</TableHead>
                  <TableHead>Monto</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordenes.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="whitespace-nowrap">{fecha(o.createdAt)}</TableCell>
                    <TableCell>{o.evento.nombre}</TableCell>
                    <TableCell>{o.email || o.nombre || "—"}</TableCell>
                    <TableCell>{medio(o.proveedor)}</TableCell>
                    <TableCell className="whitespace-nowrap">{pesos(o.monto)}</TableCell>
                    <TableCell>
                      {o.estado}
                      {(o.nota || o.estadoProveedor) && (
                        <p className="text-xs text-muted-foreground max-w-xs truncate" title={o.nota || o.estadoProveedor || ""}>
                          {o.nota || o.estadoProveedor}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>{o.proveedorOrdenId && <VerificarOrden ordenId={o.id} />}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="p-4">
          <CardTitle className="text-base">Pagos ({pagos.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Evento</TableHead>
                <TableHead>Comprador</TableHead>
                <TableHead>Medio</TableHead>
                <TableHead>Entradas</TableHead>
                <TableHead>Monto</TableHead>
                <TableHead>Comisión</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibles.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground">
                    No hay pagos con esos filtros
                  </TableCell>
                </TableRow>
              )}
              {visibles.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="whitespace-nowrap">{fecha(p.createdAt)}</TableCell>
                  <TableCell>{p.evento}</TableCell>
                  <TableCell>
                    {p.comprador || "—"}
                    {p.email && <p className="text-xs text-muted-foreground">{p.email}</p>}
                  </TableCell>
                  <TableCell>
                    {medio(p.proveedor)}
                    <p className="text-xs text-muted-foreground">{CANALES[p.canal] ?? p.canal}</p>
                  </TableCell>
                  <TableCell>{p.entradas}</TableCell>
                  <TableCell className="whitespace-nowrap">{pesos(p.monto)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {p.comision === null ? "—" : `${p.comisionEstimada ? "≈ " : ""}${pesos(p.comision)}`}
                  </TableCell>
                  <TableCell>
                    {ESTADOS[p.estado] ?? p.estado}
                    {p.devueltoMotivo && <p className="text-xs text-muted-foreground">{p.devueltoMotivo}</p>}
                    {p.estado === "APPROVED" && ["refunded", "charged_back"].includes(p.orden?.estadoProveedor ?? "") && (
                      <p className="text-xs text-red-600">La pasarela informa devolución</p>
                    )}
                  </TableCell>
                  <TableCell>{p.estado !== "DEVUELTO" && <DevolverPago pagoId={p.id} />}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {paginas > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          {pagina > 1 && <Link href={enlace(pagina - 1)}>← Anterior</Link>}
          <span>Página {pagina} de {paginas}</span>
          {pagina < paginas && <Link href={enlace(pagina + 1)}>Siguiente →</Link>}
        </div>
      )}
    </div>
  );
}
