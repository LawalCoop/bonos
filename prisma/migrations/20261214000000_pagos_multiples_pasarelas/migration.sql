-- DropIndex
DROP INDEX "Pago_mercadoPagoId_key";

-- DropIndex
DROP INDEX "Pago_mercadoPagoId_idx";

-- AlterTable
ALTER TABLE "Pago" ADD COLUMN     "canal" TEXT NOT NULL DEFAULT 'WEB',
ADD COLUMN     "comision" DOUBLE PRECISION,
ADD COLUMN     "comisionEstimada" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "devueltoEn" TIMESTAMP(3),
ADD COLUMN     "devueltoMotivo" TEXT,
ADD COLUMN     "devueltoPor" TEXT,
ADD COLUMN     "eventoId" TEXT,
ADD COLUMN     "ordenId" TEXT,
ADD COLUMN     "proveedor" TEXT NOT NULL DEFAULT 'MERCADOPAGO';

-- AlterTable
ALTER TABLE "Configuracion" ADD COLUMN     "bpnActivo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "bpnComisionPorcentaje" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "mercadoPagoActivo" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "Orden" (
    "id" TEXT NOT NULL,
    "proveedor" TEXT NOT NULL,
    "canal" TEXT NOT NULL DEFAULT 'WEB',
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "eventoId" TEXT NOT NULL,
    "usuarioId" TEXT,
    "email" TEXT,
    "nombre" TEXT,
    "telefono" TEXT,
    "cantidad" INTEGER NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,
    "precioLista" DOUBLE PRECISION,
    "descuentos" JSONB NOT NULL,
    "proveedorOrdenId" TEXT,
    "proveedorNumero" TEXT,
    "checkoutUrl" TEXT,
    "estadoProveedor" TEXT,
    "nota" TEXT,
    "creadaPor" TEXT,
    "venceEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Orden_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Orden_eventoId_estado_idx" ON "Orden"("eventoId", "estado");

-- CreateIndex
CREATE INDEX "Orden_estado_createdAt_idx" ON "Orden"("estado", "createdAt");

-- CreateIndex
CREATE INDEX "Orden_proveedor_proveedorOrdenId_idx" ON "Orden"("proveedor", "proveedorOrdenId");

-- CreateIndex
CREATE INDEX "Pago_createdAt_idx" ON "Pago"("createdAt");

-- CreateIndex
CREATE INDEX "Pago_eventoId_idx" ON "Pago"("eventoId");

-- CreateIndex
CREATE UNIQUE INDEX "Pago_proveedor_mercadoPagoId_key" ON "Pago"("proveedor", "mercadoPagoId");

-- AddForeignKey
ALTER TABLE "Orden" ADD CONSTRAINT "Orden_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pago" ADD CONSTRAINT "Pago_ordenId_fkey" FOREIGN KEY ("ordenId") REFERENCES "Orden"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Los pagos anteriores no guardaban el evento: se toma de sus bonos.
UPDATE "Pago" p SET "eventoId" = (
  SELECT b."eventoId" FROM "Bono" b WHERE b."pagoId" = p."id" LIMIT 1
) WHERE p."eventoId" IS NULL;
