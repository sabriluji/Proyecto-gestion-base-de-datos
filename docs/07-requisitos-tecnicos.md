# 7. Requisitos técnicos y su cumplimiento

| # | Requisito | Cumplimiento |
|---|---|---|
| 1 | Triggers (10%) | Triggers de auditoría (ins/upd/del) con `Operacion`, `Fecha`, `Usuario` y valores anteriores/nuevos, y trigger de validación `trg_val_SalidasLote` (caducidad y mismo alimento). |
| 2 | Transacciones (10%) | Surtido transaccional FEFO en el SP `SurtirSolicitud` invocado desde `POST /api/solicitudes/:id/surtir` (`BEGIN TRANSACTION` / `COMMIT` / `ROLLBACK`). |
| 3 | Procedimientos almacenados (10%) | `RecibirLote`, `RegistrarSolicitud`, `RegistrarSolicitudMulti`, `LotePorCaducidad`, `SurtirSolicitud`, `ConsultarOrigenSalida`, más SPs de cifrado/descifrado. |
| 4 | Tablas de auditoría (10%) | Tablas de auditoría por entidad capturando `Operacion`, `Fecha`, `Usuario` (`SUSER_SNAME()`) y valores anteriores/nuevos (omitiendo campos sensibles). |
| 5 | Secuencias y fragmentación (10%) | `SEQUENCE Seq_Folios`; PIVOT por zona y mes; fragmentación horizontal de Lotes (`Lotes_2025`, `Lotes_2026`). |
| 6 | Técnicas avanzadas (10%) | `CASE` para vigencia, `JOIN` salidas–lotes–donantes, `DENSE_RANK()` de organizaciones. |
| 7 | Índices (10%) | `IX_Donantes_Correo` y `IX_Lotes_Alimento_Caducidad (IdAlimento, Caducidad, IdLote) INCLUDE (Existencia)`, con comparación de planes de ejecución en [09-evidencias-y-planes.md](09-evidencias-y-planes.md). |
| 8 | Manejo de errores (10%) | `TRY/CATCH`, `ROLLBACK`, registro en tabla `Errores` tras revertir y `THROW` en todos los SPs. |
| 9 | Seguridad y cifrado (10%) | `MASTER KEY`, `CERTIFICATE`, `SYMMETRIC KEY` (`AES_256`); `EncryptByKey`/`DecryptByKey`; contraseñas con `bcrypt`; endpoints y roles protegidos en servidor. |
| 10 | Documentación (10%) | Documentación en `docs/`, 3 diagramas UML en `docs/diagrams/`, pruebas automatizadas (`npm test`) y evidencias en `docs/09-evidencias-y-planes.md`. |