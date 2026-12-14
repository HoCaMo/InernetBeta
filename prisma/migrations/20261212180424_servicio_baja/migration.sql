-- AlterTable
ALTER TABLE "servicio" ADD COLUMN     "activo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "fecha_baja" TIMESTAMPTZ;
