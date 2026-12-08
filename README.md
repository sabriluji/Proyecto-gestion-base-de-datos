# Sistema de Trazabilidad para un Banco de Alimentos

Aplicación web (Node.js + Express) sobre SQL Server que implementa el modelo de datos, reglas de negocio y requisitos técnicos del documento original.

## Estructura

- `Banco alimentos SemiFInal.sql` — script de base de datos vigente (tablas, cifrado, auditoría, triggers, SPs, datos de prueba).
- `sql/portal_organizacion.sql` — script independiente del SP `RegistrarSolicitudMulti` (solicitudes con varios renglones); ya está incluido también en el script vigente.
- `Banco alimentos SQL.sql` — versión previa del script, se conserva como referencia.
- `src/` — backend Node.js.
- `public/` — interfaz web.
- `docs/` — documentación y diagramas UML (`docs/diagrams`).
