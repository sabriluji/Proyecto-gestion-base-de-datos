# Documentación – Sistema de Trazabilidad para un Banco de Alimentos

Índice de la documentación del proyecto.

1. [Introducción y alcance](01-introduccion-y-alcance.md)
2. [Modelo de datos](02-modelo-de-datos.md)
3. [Reglas de negocio](03-reglas-de-negocio.md)
4. [Roles y permisos](04-roles-y-permisos.md)
5. [Arquitectura de la aplicación (Node.js)](05-arquitectura-node.md)
6. [Diagramas UML](06-diagramas-uml.md)
7. [Requisitos técnicos y su cumplimiento](07-requisitos-tecnicos.md)
8. [Ejecución e instalación](08-ejecucion.md)
9. [Evidencias de pruebas y comparación de planes de ejecución](09-evidencias-y-planes.md)

## Artefactos del proyecto

- Script de base de datos: `Banco alimentos SemiFInal.sql` (SQL Server 2022+); el SP de solicitudes multi-renglón también está en `sql/portal_organizacion.sql`.
- Aplicación web: `src/` (Node.js + Express) y `public/` (interfaz).
- Documentación: `docs/`.