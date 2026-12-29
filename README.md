# Internet Fibra — Sistema de Gestión de Clientes y Cobranza

Sistema web interno para una empresa de internet por fibra óptica. Gestiona clientes, contratos (planes), facturación mensual, cobranzas y boletas, con un flujo de aprobación jerárquico de tres roles: **Jefe**, **Administrador** y **Trabajador**.

Construido con **Next.js 16 (App Router)**, **Prisma**, **PostgreSQL** y **Auth.js (NextAuth v5)**. Desplegado en **Vercel** con base de datos en **Neon**.

---

## 👥 ¿Qué puede hacer cada rol?

Jerarquía: **Jefe → Administrador → Trabajador**. Todo cambio sobre clientes y trabajadores es una **solicitud** con auditoría (quién la pidió y quién la resolvió). Nadie aprueba lo suyo: lo del trabajador lo resuelve su administrador o el jefe; lo del administrador, solo el jefe.

### 👷 Trabajador

- Registrar clientes con un formulario por secciones: documento con longitud exacta (DNI 8, RUC 11, CE 9, Pasaporte 9), ubigeo con buscador, ubicación obligatoria en el mapa, plan del catálogo de su administrador, fecha y hora de instalación, derecho de instalación y servicio adicional.
- Para clientes con **RUC**: razón social, dirección fiscal y representante legal.
- Ver solo sus clientes y solicitar edición (incluye teléfono y documento), eliminación, cambio de plan, precio o fechas de pago, agregar otro plan y **prórroga de pago**.
- **Ver y descargar las boletas** de sus clientes (solo lectura: no puede emitir ni modificar nada).
- Renovar su contraseña y consultar sus notificaciones.

### 🧑‍💼 Administrador

- Resolver las solicitudes de sus trabajadores y de sus clientes.
- Solicitar al jefe: crear, editar o eliminar trabajadores, pasarlos a otro administrador y transferir clientes.
- Ver y gestionar los clientes de su equipo, con el estado de cada contrato.
- **Cobranzas**: registrar pagos (Pagar Mes / Pagar Deuda), aprobar prórrogas, emitir períodos a mano, asignar cobrador, dar de baja contratos y cambiar un plan entre **prepago y postpago**.
- Ver boletas y el análisis financiero de su equipo, y descargar Excel.

### 👑 Jefe

- Todo lo anterior sobre **todo** el sistema.
- Crear administradores y resolver las solicitudes de administradores.
- **Catálogo de planes** (`/jefe/planes`): crear, editar y dar de baja planes (para todos o para administradores elegidos) y migrar clientes de plan, con aviso a administradores y trabajadores.
- Mapa de clientes coloreado por administrador.

---

## 💳 Facturación y cobranza

- **Precios con IGV incluido (18%).** Cada plan tiene su día de cobro (por defecto el 1) y su día de vencimiento (por defecto, el penúltimo del mes), ambos configurables.
- **Al aceptar un cliente** se generan dos recibos: el 1 (instalación + mes + adicional, ya pagado) y el 2 (mes siguiente con descuento prorrateado por los días no usados).
- **Cron diario** (Vercel Cron, protegido con `CRON_SECRET`):
  1. Marca como **VENCIDO** lo pendiente cuya fecha pasó.
  2. Tras **7 días de gracia**, el plan pasa de **postpago a prepago**.
  3. El **día 20** emite el recibo del mes siguiente (solo planes postpago).
  4. **Suspende** los planes prepago sin el mes actual pagado y los **reactiva** al registrar el pago.
- **Prórroga de pago**: solicitud de 1 a 7 días, una por recibo, antes del vencimiento; la resuelve el administrador o el jefe.
- **Cambio de modalidad** (jefe o administrador, solo si el mes actual no está pagado): de postpago a prepago es directo; de prepago a postpago se elige un plan nuevo del catálogo, el plan anterior queda como historial y el recibo impago del mes pasa al plan nuevo.
- **Contratos**: cada plan tiene código (`CTR-0001`), estado **Activo / Suspendido / Baja** y cobrador asignable.
- **Cobranzas**: etiquetas de morosidad (al día, 1 mes, 2 meses, 3+ meses, suspendidos, bajas), búsqueda, emisión manual de períodos y descarga a **Excel** (clientes y recibos pendientes).
- **Confirmaciones** en una ventana central (Aceptar / Rechazar) y **avisos al equipo** que indican quién hizo cada acción (nombre y rol).
- **Finanzas**: cobrado hoy y del mes (frente al anterior), por cobrar, vencido, facturación de los últimos 14 días y contratos por estado.

---

## 🧾 Boletas

- Se genera una boleta al **registrar el pago** de un recibo, con valor de venta e IGV discriminados.
- **PDF descargable** y **vista web idéntica**: cabecera con logo, historial de facturación, resumen, descuentos, métodos de pago y datos de la empresa.
- Clientes con RUC: usa su razón social, dirección fiscal y representante legal.
- Listado general con buscador y filtro por estado, y navegación boleta por boleta de cada cliente.
- **Integración con SUNAT** mediante una API de terceros (`SUNAT_MODO`):
  - `simulado`: pruebas internas, sin validez tributaria (marca de agua visible).
  - `real`: emite a SUNAT con credenciales en variables de entorno del servidor, con estados `PENDIENTE`, `EMITIDA` y `ERROR` y botón de reintento.

> ⚠️ Mientras `SUNAT_MODO=simulado`, las boletas son documentos internos **sin validez tributaria**.

---

## 🧰 Stack técnico

| Capa                | Tecnología                                                      |
| ------------------- | --------------------------------------------------------------- |
| Frontend / Backend  | Next.js 16 (App Router, Server Actions, Turbopack) y TypeScript |
| Base de datos       | PostgreSQL (local) y Neon (producción)                          |
| ORM                 | Prisma 6                                                        |
| Autenticación       | Auth.js v5 (credenciales, JWT, bcryptjs)                        |
| Estilos             | Tailwind CSS 4                                                  |
| Mapas y direcciones | Leaflet + OpenStreetMap y Nominatim                             |
| Documentos          | pdf-lib (boletas en PDF) y ExcelJS (Excel)                      |
| Despliegue          | GitHub → Vercel (auto-deploy + Vercel Cron)                     |

---

## 🎨 Interfaz

- **Menú lateral** con el logo y las pestañas por rol, y **subpestañas** en la parte superior de cada sección.
- Paleta de la marca: `#073B27` (principal), `#00A85A`, `#FFC000` y `#FFFFFF`.
- Notificaciones con campana (se consultan cada 8 segundos), perfil con cambio de contraseña y borrado de notificaciones anteriores al mes en curso.

---

## 🚀 Cómo correrlo localmente

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno (.env)
#    (ver la tabla de abajo)

# 3. Crear las tablas (solo en tu base LOCAL)
npx prisma migrate dev

# 4. Cargar las cuentas iniciales (jefe, administrador, trabajador)
npx prisma db seed

# 5. Levantar el proyecto
npm run dev
```

Luego entra a `http://localhost:3000`: te redirige al login.

El seed **solo crea las cuentas que no existen** y no cambia contraseñas. Si defines `SEED_PASSWORD` en tu `.env` local, las cuentas nuevas la usan; si no, se genera una al azar y se muestra **una sola vez** en la terminal.

### Variables de entorno

| Variable                                                                 | Para qué sirve                                                |
| ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `DATABASE_URL`                                                           | Conexión a PostgreSQL                                         |
| `AUTH_SECRET`                                                            | Secreto de Auth.js (`npx auth secret`)                        |
| `AUTH_URL`                                                               | URL base de la app (útil en local)                            |
| `CRON_SECRET`                                                            | Protege la ruta del cron diario                               |
| `SEED_PASSWORD`                                                          | Contraseña de las cuentas del seed (**solo local**)           |
| `SUNAT_MODO`                                                             | `simulado` o `real`                                           |
| `SUNAT_SERIE_BOLETA`                                                     | Serie de la boleta (por defecto `B001`)                       |
| `SUNAT_API_URL`, `SUNAT_API_KEY`, `SUNAT_API_SECRET`                     | Credenciales de la API de SUNAT (solo modo `real`)            |
| `SUNAT_PRODUCTO_CODIGO`, `SUNAT_ENVIO`                                   | Código de producto (opcional) y envío inmediato o por resumen |
| `EMPRESA_NOMBRE`, `EMPRESA_RUC`, `EMPRESA_DIRECCION`, `EMPRESA_TELEFONO` | Datos que salen en las boletas                                |
| `EMPRESA_METODOS_PAGO`                                                   | Métodos de pago separados por `\|`                            |

> Nunca subas el `.env` a Git ni pegues credenciales en chats o capturas.

---

## ☁️ Despliegue

- **Vercel**: cada `git push` despliega. Las mismas variables de entorno deben estar en Settings → Environment Variables.
- **Migraciones**:
  - `migrate dev` **solo en local**.
  - En Neon se usa únicamente `migrate deploy` con la URL directa, **nunca** `migrate dev` ni `reset`.
  - Orden: migrar la base de producción **antes** del `git push`.
  - Limpia `$env:DATABASE_URL` de la terminal después de cada migración a Neon.
- **Cron**: configurado en `vercel.json` y autenticado con `CRON_SECRET`. En producción conviene mantener **una sola** ruta de cron.
- En producción Next oculta los errores lanzados desde Server Actions, por eso las acciones devuelven `{ ok, error }`.

---

## 🗂️ Estructura del proyecto

```
app/
├── jefe/            → Panel del jefe, catálogo de planes
├── administrador/   → Panel del administrador
├── trabajador/      → Panel del trabajador
├── clientes/        → Gestión, registro y ficha del cliente (información, planes, edición)
├── cobranzas/       → Pagos, etiquetas de morosidad, emisión manual y Excel
├── boletas/         → Listado, vista web y PDF de cada boleta
├── finanzas/        → Análisis financiero
├── solicitudes/     → Bandeja de solicitudes por rol
├── perfil/          → Contraseña y notificaciones
├── ubigeo/          → Mapa y ubicaciones
├── api/             → Auth, notificaciones y cron
├── components/      → Menú lateral, ventana de confirmación, vista de boleta, combobox, campana
└── lib/             → Facturación, estados de contrato, emisión, cobranzas, boletas, SUNAT, planes
prisma/
├── schema.prisma    → Modelo de datos
├── migrations/      → Historial de migraciones
└── seed.ts          → Cuentas iniciales
```

### Modelo de datos (resumen)

`Usuario`, `Cliente`, `DocumentoCliente`, `Telefono`, `Ubigeo` (catálogo de Perú), `Servicio` (varios planes por cliente), `Pago`, `Boleta`, `Plan`, `PlanAdministrador`, `Solicitud` y `Notificacion`.

---

## 🛣️ Pendiente y próximos pasos

- Pasar la facturación a **SUNAT real** (cuenta en la API, certificado digital, serie y revisión del código de producto con el contador) y descargar el PDF, XML y constancia oficiales.
- Decidir si los clientes con RUC recibirán **factura** en lugar de boleta.
- Edición de la razón social y la dirección fiscal por solicitud.
- Averías y visitas técnicas.
- Más adelante: pagos en línea, bot de WhatsApp, integración con MikroTik, OLT y cajas NAP.
