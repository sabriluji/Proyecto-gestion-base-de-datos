# Sistema de Trazabilidad para un Banco de Alimentos

Aplicación web (Node.js + Express) sobre SQL Server que implementa el modelo de datos, reglas de negocio y requisitos técnicos del documento original.

## Estructura

- `Banco alimentos SemiFInal.sql` — script de base de datos vigente (tablas, cifrado, auditoría, triggers, SPs, datos de prueba).
- `sql/portal_organizacion.sql` — script independiente del SP `RegistrarSolicitudMulti` (solicitudes con varios renglones); ya está incluido también en el script vigente.
- `Banco alimentos SQL.sql` — versión previa del script, se conserva como referencia.
- `src/` — backend Node.js.
- `public/` — interfaz web.
- `docs/` — documentación y diagramas UML (`docs/diagrams`).

## Inicio rápido

```bash
npm install
cp .env.example .env   # ajustar credenciales
npm start
```

Abrir `http://localhost:3000`. Usuarios de demo: `admin/admin123`, `almacen/almacen123`, `rep1/rep123` (representante de Comedor Comunitario Norte) y el donante `central/central123`.

Ventanas públicas (sin iniciar sesión): Inicio, Donantes (directorio de empresas y inicio de sesión), Organizaciones, Almacén y Beneficiados.

Las tarjetas de los portales de Donantes y Organizaciones muestran una fotografía representativa de cada aliado. Las imágenes viven en `public/img/portal/` y, para registros nuevos sin foto asignada, se usa una ilustración genérica local.

El botón superior del sitio es **Registrarse**; el inicio de sesión se ofrece dentro de los portales de Donantes y Organizaciones, y el footer conserva un enlace de **Acceso para personal** para administradores y almacenistas.

Portal de la organización (rol Representante): permite capturar solicitudes con varios renglones de alimento y cantidad, consultar el catálogo y revisar el historial de folios. El folio se genera con la SEQUENCE `Seq_Folios`.

Directorio público de donantes: `GET /api/donantes/publico` devuelve nombre, lotes, alimentos donados, distribuidos y organizaciones alcanzadas, sin exponer RFC ni correo.

Ver `docs/README.md` para el índice completo.