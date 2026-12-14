-- CreateTable
CREATE TABLE "_DescuentoEventos" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_DescuentoEventos_AB_unique" ON "_DescuentoEventos"("A", "B");

-- CreateIndex
CREATE INDEX "_DescuentoEventos_B_index" ON "_DescuentoEventos"("B");

-- AddForeignKey
ALTER TABLE "_DescuentoEventos" ADD CONSTRAINT "_DescuentoEventos_A_fkey" FOREIGN KEY ("A") REFERENCES "Descuento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DescuentoEventos" ADD CONSTRAINT "_DescuentoEventos_B_fkey" FOREIGN KEY ("B") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
