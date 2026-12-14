-- CreateEnum
CREATE TYPE "modalidad_enum" AS ENUM ('POSTPAGO', 'PREPAGO');

-- AlterEnum
ALTER TYPE "tipo_solicitud_enum" ADD VALUE 'PRORROGA_PAGO';

-- AlterTable
ALTER TABLE "pago" ADD COLUMN     "prorrogado" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "servicio" ADD COLUMN     "modalidad" "modalidad_enum" NOT NULL DEFAULT 'POSTPAGO';

-- CreateTable
CREATE TABLE "boleta" (
    "id_boleta" SERIAL NOT NULL,
    "serie" VARCHAR(4) NOT NULL DEFAULT 'B001',
    "id_pago" INTEGER NOT NULL,
    "base" DECIMAL(8,2) NOT NULL,
    "igv" DECIMAL(8,2) NOT NULL,
    "total" DECIMAL(8,2) NOT NULL,
    "fecha_emision" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "boleta_pkey" PRIMARY KEY ("id_boleta")
);

-- CreateIndex
CREATE UNIQUE INDEX "boleta_id_pago_key" ON "boleta"("id_pago");

-- AddForeignKey
ALTER TABLE "boleta" ADD CONSTRAINT "boleta_id_pago_fkey" FOREIGN KEY ("id_pago") REFERENCES "pago"("id_pago") ON DELETE CASCADE ON UPDATE CASCADE;
