"use client";

import { useState } from "react";
import {
  TIPO_ACCION_LABELS,
  TIPO_INSTALACION_LABELS,
} from "@/app/lib/constantes";

type PlanDisp = { idPlan: number; nombre: string; precioMensual: number };

const inputClass =
  "w-full rounded-md border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-600 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30";
const labelClass = "mb-1 block text-sm text-slate-300";

// Campos de UN plan de internet. Se usa al crear un cliente y al agregarle otro plan.
// Para reiniciarlo después de enviar, vuelve a montarlo cambiándole la prop "key".
export default function CamposServicio({ planes }: { planes: PlanDisp[] }) {
  const [idPlan, setIdPlan] = useState(
    planes[0] ? String(planes[0].idPlan) : "",
  );
  const planElegido = planes.find((p) => String(p.idPlan) === idPlan);
  const [tieneCosto, setTieneCosto] = useState("no");
  const [tieneAdicional, setTieneAdicional] = useState("no");
  const [hora, setHora] = useState("9");
  const [minuto, setMinuto] = useState("00");

  // Solo dígitos, máximo 2
  const soloDigitos = (v: string) => v.replace(/\D/g, "").slice(0, 2);
  const ajustarHora = () => {
    const n = Number(hora);
    setHora(hora === "" ? "9" : String(Math.min(12, Math.max(1, n))));
  };
  const ajustarMinuto = () => {
    const n = Number(minuto);
    setMinuto(String(Math.min(59, n)).padStart(2, "0"));
  };

  return (
    <div className="@container space-y-3">
      {/* Fila 1: plan, pago, acción, tipo */}
      <div className="grid gap-3 @xl:grid-cols-2 @3xl:grid-cols-4">
        <div>
          <label className={labelClass}>Plan tarifario *</label>
          {planes.length === 0 ? (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-400">
              No hay planes disponibles para ti. Pide al jefe que te habilite
              alguno.
            </p>
          ) : (
            <select
              name="idPlan"
              required
              value={idPlan}
              onChange={(e) => setIdPlan(e.target.value)}
              className={inputClass}
            >
              {planes.map((p) => (
                <option key={p.idPlan} value={p.idPlan}>
                  {p.nombre}
                </option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label className={labelClass}>Pago del mes</label>
          <input
            readOnly
            tabIndex={-1}
            value={
              planElegido ? `S/ ${planElegido.precioMensual.toFixed(2)}` : ""
            }
            className={`${inputClass} cursor-default bg-slate-800 font-medium text-amber-400`}
          />
        </div>
        <div>
          <label className={labelClass}>Tipo de acción *</label>
          <select
            name="tipoAccion"
            required
            defaultValue="INSTALACION_NUEVA"
            className={inputClass}
          >
            {Object.entries(TIPO_ACCION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Fijo / No fijo *</label>
          <select
            name="tipoInstalacion"
            required
            defaultValue="FIJO"
            className={inputClass}
          >
            {Object.entries(TIPO_INSTALACION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="border-t border-slate-800" />

      {/* Fila 2: fecha y hora, derecho de instalación */}
      <div className="grid gap-3 @xl:grid-cols-2 @3xl:grid-cols-4">
        <div className="@3xl:col-span-2">
          <label className={labelClass}>Fecha y hora de instalación *</label>
          <div className="grid grid-cols-[1.6fr_0.6fr_auto_0.6fr_0.7fr] items-center gap-2">
            <input
              name="fechaInstalacion"
              type="date"
              required
              className={inputClass}
            />
            <input
              name="horaInstalacion"
              type="text"
              inputMode="numeric"
              required
              placeholder="09"
              aria-label="Hora (1 a 12)"
              title="Hora de 1 a 12"
              value={hora}
              onChange={(e) => setHora(soloDigitos(e.target.value))}
              onBlur={ajustarHora}
              className={`${inputClass} text-center`}
            />
            <span className="text-slate-400">:</span>
            <input
              name="minutoInstalacion"
              type="text"
              inputMode="numeric"
              required
              placeholder="00"
              aria-label="Minutos (0 a 59)"
              title="Minutos de 00 a 59"
              value={minuto}
              onChange={(e) => setMinuto(soloDigitos(e.target.value))}
              onBlur={ajustarMinuto}
              className={`${inputClass} text-center`}
            />
            <select
              name="periodoInstalacion"
              defaultValue="AM"
              className={inputClass}
            >
              <option value="AM">AM</option>
              <option value="PM">PM</option>
            </select>
          </div>
        </div>
        <div>
          <label className={labelClass}>¿Derecho de instalación?</label>
          <select
            name="tieneCostoInstalacion"
            value={tieneCosto}
            onChange={(e) => setTieneCosto(e.target.value)}
            className={inputClass}
          >
            <option value="no">No</option>
            <option value="si">Sí</option>
          </select>
        </div>
        {tieneCosto === "si" && (
          <div>
            <label className={labelClass}>Monto (S/) *</label>
            <input
              name="derechoInstalacion"
              type="number"
              min="0"
              step="0.01"
              required
              placeholder="200.00"
              className={inputClass}
            />
          </div>
        )}
      </div>

      {/* Fila 3: servicio adicional */}
      <div className="grid gap-3 @xl:grid-cols-2 @3xl:grid-cols-4">
        <div>
          <label className={labelClass}>¿Servicio adicional?</label>
          <select
            name="tieneServicioAdicional"
            value={tieneAdicional}
            onChange={(e) => setTieneAdicional(e.target.value)}
            className={inputClass}
          >
            <option value="no">No</option>
            <option value="si">Sí</option>
          </select>
        </div>
        {tieneAdicional === "si" && (
          <>
            <div className="@3xl:col-span-2">
              <label className={labelClass}>¿Qué servicio adicional? *</label>
              <input
                name="servicioAdicionalDetalle"
                required
                maxLength={120}
                placeholder="Ej: punto de red adicional, extensión de cable, repetidor WiFi"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Precio (S/) *</label>
              <input
                name="servicioAdicionalPrecio"
                type="number"
                min="0"
                step="0.01"
                required
                placeholder="50.00"
                className={inputClass}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
