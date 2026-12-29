-- AlterTable
ALTER TABLE "servicio" ADD COLUMN     "fecha_suspension" TIMESTAMPTZ,
ADD COLUMN     "id_cobrador" INTEGER,
ADD COLUMN     "suspendido" BOOLEAN NOT NULL DEFAULT false;

-- AddForeignKey
ALTER TABLE "servicio" ADD CONSTRAINT "servicio_id_cobrador_fkey" FOREIGN KEY ("id_cobrador") REFERENCES "usuario"("id_usuario") ON DELETE SET NULL ON UPDATE CASCADE;
