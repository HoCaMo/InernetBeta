"use client";

import { useTransition, useState, useRef, useMemo } from "react";
import Link from "next/link";
import { crearClienteConSolicitud } from "@/app/solicitudes/actions";
import { completarDatosEmpresa } from "./datosEmpresa";
import { LONGITUD_DOCUMENTO } from "@/app/lib/constantes";
import Combobox from "@/app/components/Combobox";
import SelectorUbicacionMapa from "@/app/components/SelectorUbicacionMapa";
import CamposServicio from "@/app/components/CamposServicio";

type Ubigeo = {
  idUbigeo: number;
  departamento: string;
  provincia: string;
  distrito: string;
};
type PlanDisp = { idPlan: number; nombre: string; precioMensual: number };

const inputClass =
  "w-full rounded-md border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-600 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30";
const labelClass = "mb-1 block text-sm text-slate-300";
const sectionClass =
  "@container overflow-hidden rounded-lg border border-slate-800 bg-slate-900/60";
const sectionTitle =
  "bg-emerald-500 px-4 py-2 text-sm font-semibold uppercase tracking-wide text-white";
const sectionBody = "space-y-3 p-4";
const grid2 = "grid gap-3 @xl:grid-cols-2";
const grid4 = "grid gap-3 @xl:grid-cols-2 @3xl:grid-cols-4";

export default function ClienteNuevoForm({
  ubigeos,
  planes,
}: {
  ubigeos: Ubigeo[];
  planes: PlanDisp[];
}) {
  const [isPending, startTransition] = useTransition();
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reinicio, setReinicio] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  const [tipoDocumento, setTipoDocumento] = useState("DNI");
  const [numeroDocumento, setNumeroDocumento] = useState("");
  const longitudEsperada = LONGITUD_DOCUMENTO[tipoDocumento];
  const longitudActual = numeroDocumento.length;
  const documentoValido = longitudActual === longitudEsperada;
  const documentoTocado = longitudActual > 0;

  const departamentos = useMemo(
    () => Array.from(new Set(ubigeos.map((u) => u.departamento))).sort(),
    [ubigeos],
  );
  const [departamento, setDepartamento] = useState("");
  const provincias = useMemo(
    () =>
      Array.from(
        new Set(
          ubigeos
            .filter((u) => u.departamento === departamento)
            .map((u) => u.provincia),
        ),
      ).sort(),
    [ubigeos, departamento],
  );
  const [provincia, setProvincia] = useState("");
  const distritos = useMemo(
    () =>
      Array.from(
        new Set(
          ubigeos
            .filter(
              (u) =>
                u.departamento === departamento && u.provincia === provincia,
            )
            .map((u) => u.distrito),
        ),
      ).sort(),
    [ubigeos, departamento, provincia],
  );
  const [distrito, setDistrito] = useState("");

  const [latitud, setLatitud] = useState<number | null>(null);
  const [longitud, setLongitud] = useState<number | null>(null);

  function handleSubmit(formData: FormData) {
    setError(null);

    if (!documentoValido) {
      setError(
        `El número de ${tipoDocumento} debe tener exactamente ${longitudEsperada} caracteres (llevas ${longitudActual}).`,
      );
      return;
    }
    if (!departamento || !provincia || !distrito) {
      setError("Selecciona departamento, provincia y distrito de la lista.");
      return;
    }
    if (latitud === null || longitud === null) {
      setError("Marca la ubicación exacta del cliente en el mapa.");
      return;
    }

    const esRuc = tipoDocumento === "RUC";
    const razonSocial = String(formData.get("razonSocial") ?? "").trim();
    const direccionFiscal = String(
      formData.get("direccionFiscal") ?? "",
    ).trim();
    if (esRuc && (!razonSocial || !direccionFiscal)) {
      setError("Para un RUC completa la razón social y la dirección fiscal.");
      return;
    }

    startTransition(async () => {
      try {
        const resultado = await crearClienteConSolicitud(formData);
        if (!resultado.ok) {
          setError(resultado.error);
          return;
        }
        if (esRuc) {
          const e = await completarDatosEmpresa(
            numeroDocumento,
            razonSocial,
            direccionFiscal,
          );
          if (!e.ok) {
            setError(
              `El cliente se creó, pero no se guardaron los datos de la empresa: ${e.error}`,
            );
          }
        }
        setEnviado(true);
        formRef.current?.reset();
        setNumeroDocumento("");
        setTipoDocumento("DNI");
        setDepartamento("");
        setProvincia("");
        setDistrito("");
        setLatitud(null);
        setLongitud(null);
        setReinicio((r) => r + 1); // reinicia los campos del plan
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Error al crear el cliente",
        );
      }
    });
  }

  return (
    <div className="space-y-6">
      {enviado && (
        <p className="rounded-lg border-l-2 border-emerald-500 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
          Cliente enviado a revisión.{" "}
          <Link href="/solicitudes" className="underline">
            Ver estado en Solicitudes →
          </Link>
        </p>
      )}
      {error && (
        <p className="rounded-lg border-l-2 border-red-500 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {error}
        </p>
      )}

      <form ref={formRef} action={handleSubmit} className="space-y-5">
        <input type="hidden" name="latitud" value={latitud ?? ""} />
        <input type="hidden" name="longitud" value={longitud ?? ""} />

        <section className={sectionClass}>
          <h2 className={sectionTitle}>Registro de cliente</h2>
          <div className={sectionBody}>
            <div className={grid2}>
              <div>
                <label className={labelClass}>
                  {tipoDocumento === "RUC"
                    ? "Nombres del contacto *"
                    : "Nombres *"}
                </label>
                <input name="nombre" required className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>
                  {tipoDocumento === "RUC"
                    ? "Apellidos del contacto *"
                    : "Apellidos *"}
                </label>
                <input name="apellido" required className={inputClass} />
              </div>
            </div>

            <div className={grid4}>
              <div>
                <label className={labelClass}>Tipo de identificación *</label>
                <select
                  name="tipoDocumento"
                  required
                  value={tipoDocumento}
                  onChange={(e) => {
                    setTipoDocumento(e.target.value);
                    setNumeroDocumento("");
                  }}
                  className={inputClass}
                >
                  <option value="DNI">DNI</option>
                  <option value="PASAPORTE">Pasaporte</option>
                  <option value="CE">Carné de Extranjería</option>
                  <option value="RUC">RUC</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Dni. / Cédula / RUC *</label>
                <input
                  name="numeroDocumento"
                  required
                  value={numeroDocumento}
                  onChange={(e) => setNumeroDocumento(e.target.value)}
                  maxLength={longitudEsperada}
                  className={`${inputClass} ${
                    documentoTocado
                      ? documentoValido
                        ? "border-emerald-600 focus:border-emerald-500"
                        : "border-red-600 focus:border-red-500"
                      : ""
                  }`}
                />
                <p
                  className={`mt-1 text-xs ${!documentoTocado ? "text-slate-500" : documentoValido ? "text-emerald-400" : "text-red-400"}`}
                >
                  {longitudActual}/{longitudEsperada} caracteres exactos para{" "}
                  {tipoDocumento}
                </p>
              </div>
              <div>
                <label className={labelClass}>Celular / Móvil</label>
                <input name="telefono" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Email</label>
                <input name="correo" type="email" className={inputClass} />
              </div>
            </div>

            <div className={grid4}>
              <div className="@3xl:col-span-2">
                <label className={labelClass}>
                  Domicilio de la instalación *
                </label>
                <input
                  name="domicilioInstalacion"
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Nacionalidad *</label>
                <select
                  name="nacionalidad"
                  required
                  defaultValue="PERUANA"
                  className={inputClass}
                >
                  <option value="PERUANA">Peruana</option>
                  <option value="EXTRANJERA">Extranjera</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Representante legal</label>
                <input name="representanteLegal" className={inputClass} />
              </div>
            </div>

            {tipoDocumento === "RUC" && (
              <div className={grid2}>
                <div>
                  <label className={labelClass}>Razón social *</label>
                  <input
                    name="razonSocial"
                    required
                    maxLength={150}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Dirección fiscal *</label>
                  <input
                    name="direccionFiscal"
                    required
                    maxLength={200}
                    className={inputClass}
                  />
                </div>
              </div>
            )}

            {ubigeos.length === 0 ? (
              <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-400">
                Aún no hay departamentos/provincias/distritos registrados.
              </p>
            ) : (
              <div className="grid gap-3 @xl:grid-cols-3">
                <div>
                  <label className={labelClass}>Departamento *</label>
                  <Combobox
                    name="departamento"
                    value={departamento}
                    options={departamentos}
                    placeholder="Ej: Lima"
                    onChange={(v) => {
                      setDepartamento(v);
                      setProvincia("");
                      setDistrito("");
                    }}
                  />
                </div>
                <div>
                  <label className={labelClass}>Provincia *</label>
                  <Combobox
                    name="provincia"
                    value={provincia}
                    options={provincias}
                    disabled={!departamento}
                    placeholder="Ej: Lima"
                    onChange={(v) => {
                      setProvincia(v);
                      setDistrito("");
                    }}
                  />
                </div>
                <div>
                  <label className={labelClass}>Distrito *</label>
                  <Combobox
                    name="distrito"
                    value={distrito}
                    options={distritos}
                    disabled={!provincia}
                    placeholder="Ej: Miraflores"
                    onChange={setDistrito}
                  />
                </div>
              </div>
            )}

            <div>
              <label className={labelClass}>
                Coordenadas / ubicación exacta en el mapa *
              </label>
              <SelectorUbicacionMapa
                latitud={latitud}
                longitud={longitud}
                onSeleccionar={(lat, lng) => {
                  setLatitud(lat);
                  setLongitud(lng);
                }}
              />
            </div>
          </div>
        </section>

        <section className={sectionClass}>
          <h2 className={sectionTitle}>Datos del servicio</h2>
          <div className={sectionBody}>
            <div className={grid4}>
              <div>
                <label className={labelClass}>Uso del servicio *</label>
                <select
                  name="usoServicio"
                  required
                  defaultValue="HOGAR"
                  className={inputClass}
                >
                  <option value="HOGAR">Uso del hogar</option>
                  <option value="RESIDENCIAL">Uso residencial</option>
                  <option value="COMERCIAL">Uso comercial</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Condición del cliente *</label>
                <select
                  name="condicionCliente"
                  required
                  defaultValue="INTEGRACION"
                  className={inputClass}
                >
                  <option value="INTEGRACION">Integración</option>
                  <option value="MIGRACION">Migración</option>
                </select>
              </div>
            </div>
            <div className="border-t border-slate-800" />
            <CamposServicio key={reinicio} planes={planes} />
            <p className="text-xs text-slate-500">
              Si el cliente necesita más planes, se agregan desde su ficha una
              vez aprobado.
            </p>
          </div>
        </section>

        <div className="flex justify-center gap-3 pt-1">
          <button
            type="submit"
            disabled={isPending || !documentoValido}
            className="rounded-md bg-emerald-500 px-6 py-2 text-sm font-medium text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending
              ? "Guardando..."
              : !documentoValido
                ? "Corrige el número de documento"
                : "Guardar"}
          </button>
          <Link
            href="/trabajador"
            className="rounded-md bg-red-600 px-6 py-2 text-sm font-medium text-white transition hover:bg-red-500"
          >
            Salir
          </Link>
        </div>
      </form>
    </div>
  );
}
