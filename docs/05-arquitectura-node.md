# 5. Arquitectura de la aplicación (Node.js)

- **Backend:** Node.js + Express (`src/server.js`).
- **Conexión a SQL Server:** paquete `mssql` (TCP, puerto 1433) con autenticación SQL (`src/config/db.js`).
- **Rutas:** `src/routes/*` (auth, alimentos, donantes, organizaciones, lotes, solicitudes, salidas, reportes).
- **Autenticación:** JWT con roles (`src/middleware/auth.js`).
- **Frontend:** archivos estáticos en `public/`.

## Endpoints principales

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | /api/auth/login | público | Obtiene token JWT (personal interno, organizaciones y donantes) |
| POST | /api/auth/register | Administrador | Registra personal interno (`Administrador` o `Almacenista`) |
| GET | /api/alimentos | público | Lista alimentos |
| GET | /api/donantes | Administrador/Almacenista | Lista donantes (sin campo cifrado) |
| POST | /api/donantes | Administrador | Registra donante (SP `RegistrarDonante`) |
| GET | /api/donantes/publico | público | Directorio de donantes con su impacto (sin RFC ni correo) |
| POST | /api/donantes/registro | público | Registra donante y crea su cuenta |
| GET | /api/donantes/:id/fiscal | Administrador | Descifra identificador fiscal |
| GET | /api/organizaciones | público | Lista organizaciones (nombre y zona) |
| POST | /api/organizaciones | Administrador | Registra organización (SP `RegistrarOrganizacion`) |
| GET | /api/organizaciones/resumen | público | Directorio de organizaciones con impacto por zona |
| POST | /api/organizaciones/registro | público | Registra organización y su representante |
| GET | /api/organizaciones/:id/documento | Administrador | Descifra documento |
| GET | /api/beneficiados | público | Cadena trazable donante → lote → organización |
| GET | /api/portal-organizacion/mi-panel | Representante | Panel, catálogo e historial de la organización |
| POST | /api/portal-organizacion/solicitudes | Representante | Solicitud multi-renglón (SP `RegistrarSolicitudMulti`) |
| GET | /api/lotes | Administrador/Almacenista | Lista lotes |
| POST | /api/lotes | Almacenista/Administrador | Recibe lote (SP `RecibirLote`) |
| GET | /api/lotes/elegible?alimento= | Almacenista/Administrador | Lote elegible por caducidad (SP `LotePorCaducidad`) |
| GET | /api/solicitudes | Administrador/Almacenista | Lista solicitudes |
| POST | /api/solicitudes | Representante/Administrador | Registra solicitud (SP `RegistrarSolicitud`) |
| POST | /api/solicitudes/:id/surtir | Almacenista/Administrador | Surtido transaccional FEFO (SP `SurtirSolicitud`) |
| GET | /api/salidas | Administrador/Almacenista | Lista salidas |
| GET | /api/salidas/:id/origen | Administrador/Almacenista | Origen de salida (SP `ConsultarOrigenSalida`) |
| GET | /api/reportes/inicio | público | Indicadores públicos de impacto en Inicio |
| GET | /api/reportes/pivot | Administrador/Almacenista | PIVOT por zona y mes |
| GET | /api/reportes/vigencia | Administrador/Almacenista | Clasificación por vigencia (CASE) |
| GET | /api/reportes/ranking | Administrador/Almacenista | DENSE_RANK de organizaciones |
| GET | /api/reportes/fragmentacion | Administrador/Almacenista | Fragmentación horizontal `Lotes_2025` / `Lotes_2026` |