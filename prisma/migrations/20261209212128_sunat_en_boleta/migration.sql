-- AlterTable
ALTER TABLE "boleta" ADD COLUMN     "error_sunat" VARCHAR(300),
ADD COLUMN     "estado_sunat" VARCHAR(12) NOT NULL DEFAULT 'PENDIENTE',
ADD COLUMN     "id_externo" VARCHAR(60),
ADD COLUMN     "numero_sunat" VARCHAR(20),
ADD COLUMN     "serie_sunat" VARCHAR(4);
