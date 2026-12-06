# 9. Evidencias de pruebas y comparación de planes de ejecución

Todas las pruebas descritas en este documento se ejecutaron directamente sobre SQL Server (`BancoAlimentos_test`) y el servidor Express mediante los scripts reproducibles incluidos en el proyecto:

- Pruebas integrales y caso de aceptación: `npm test` (`tests/caso-aceptacion.js`)
- Comparación de planes de ejecución (`SHOWPLAN_XML`): `npm run planes` (`tests/comparar-planes.js`)

---

## 9.1 Caso de aceptación FEFO (7 unidades = 4 + 3)

**Escenario solicitado:** solicitar 7 unidades existiendo dos lotes vigentes del mismo alimento con 4 y 5 unidades respectivamente. El sistema debe consumir las 4 unidades del lote que caduca primero y 3 del segundo, dejando existencias en 0 y 2, y confirmar la solicitud en una sola transacción.

**Ejecución real (`node tests/caso-aceptacion.js`):**

1. **Alta de alimento (Administrador):** `POST /api/alimentos` → `Avena Prueba FEFO (kg)`.
2. **Recepción de lotes (Almacenista, `POST /api/lotes` → `EXEC RecibirLote`):**
   - **Lote 12:** Donante `Supermercado La Central`, caducidad `2027-01-15`, existencia inicial **4**.
   - **Lote 13:** Donante `Panaderia El Trigo`, caducidad `2027-02-20`, existencia inicial **5**.
3. **Captura de solicitud (Representante `rep1`, `POST /api/portal-organizacion/solicitudes` → `EXEC RegistrarSolicitudMulti`):**
   - `IdSolicitud = 8`, `Folio = 1006` (generado por `Seq_Folios`), cantidad solicitada **7**.
4. **Surtido transaccional FEFO (Almacenista `almacen`, `POST /api/solicitudes/8/surtir` → `EXEC SurtirSolicitud`):**
   - Respuesta HTTP `200`: `Solicitud surtida y confirmada`.
   - Consumo verificado en `SalidasLote` y `Lotes`:

| Lote | Caducidad | Existencia inicial | Consumido en `SalidasLote` | Existencia final |
|---|---|---|---|---|
| Lote 12 | `2027-01-15` | 4 | **4** | **0** |
| Lote 13 | `2027-02-20` | 5 | **3** | **2** |

- **Estado de la solicitud:** `Confirmada`.
- **Trazabilidad (`GET /api/salidas/3/origen` → `EXEC ConsultarOrigenSalida`):**
  `Salida 3 → Lote 12 → Supermercado La Central → Comedor Comunitario Norte`.
- **Auditoría verificada (`LoteActualizado`):**
  `Operacion = 'UPDATE'`, `Usuario = 'banco_app'`, `Existencia_Ant = 4 → Existencia_Nueva = 0`.
- **Protección contra doble surtido:** reintentar `POST /api/solicitudes/8/surtir` devuelve `400` (`Solo se pueden surtir solicitudes en estado Pendiente`).

---

## 9.2 Rollback transaccional y registro en `Errores`

**Escenario:** `rep1` solicita **5 unidades** cuando solo quedan **2** en el Lote 13.

- `POST /api/solicitudes/:id/surtir` (`EXEC SurtirSolicitud`) devuelve HTTP `400`:
  `Producto insuficiente para el alimento 9: faltan 3 unidades`.
- **Verificación posterior al `ROLLBACK`:**
  - `Lotes.Existencia` del Lote 13 se mantiene intacta en **2**.
  - `Solicitudes.Estado` permanece en `'Pendiente'`.
  - No se generan filas parciales en `SalidasLote`.
  - Se registra el evento en la tabla `Errores` (`Procedimiento = 'SurtirSolicitud'`).

---

## 9.3 Validación de triggers (`trg_val_SalidasLote`)

| Prueba | Resultado en SQL Server | Estado |
|---|---|---|
| Insertar salida con lote caducado (`IdLote = 3`, caducidad `2026-01-20`) | `THROW 50002`: `El lote esta caducado y no es elegible` (transacción revertida) | ✅ Aprobada |
| Insertar salida con lote de otro alimento distinto al renglón (`IdLote = 1` Arroz en renglón de Avena) | `THROW 50004`: `La salida no corresponde al alimento solicitado` (transacción revertida) | ✅ Aprobada |

---

## 9.4 Validación de permisos por rol (cuentas sin permiso bloqueadas)

| Operación intentada | Cuenta / Rol | Código esperado | Código obtenido | Estado |
|---|---|---|---|---|
| `POST /api/solicitudes/:id/surtir` | `rep1` (`Representante`) | `403` | `403` | ✅ |
| `POST /api/solicitudes` para otra organización (`orgId = 2`) | `rep1` (`Representante`, `orgId = 1`) | `403` | `403` | ✅ |
| `GET /api/donantes/descifrados` | `almacen` (`Almacenista`) | `403` | `403` | ✅ |
| `GET /api/organizaciones/descifradas` | `almacen` (`Almacenista`) | `403` | `403` | ✅ |
| `POST /api/auth/register` (crear personal interno) | `almacen` (`Almacenista`) | `403` | `403` | ✅ |
| `GET /api/lotes` (inventario interno) | `central` (`Donante`) | `403` | `403` | ✅ |
| `POST /api/alimentos` (catálogo administrativo) | `central` (`Donante`) | `403` | `403` | ✅ |
| `POST /api/organizaciones` (alta administrativa) | Sin token (anónimo) | `401` | `401` | ✅ |

---

## 9.5 Cifrado AES-256 y acceso autorizado

- En la tabla `Donantes`, `IdentificadorFiscal` se almacena como `VARBINARY` cifrado (**68 bytes** en `IdDonante = 1`).
- Solo el rol `Administrador` puede invocar `GET /api/donantes/descifrados` (`ConsultarDonantesDescifrados`) y `GET /api/organizaciones/descifradas` (`ConsultarOrganizacionesDescifradas`):
  - Donante 1 descifrado: `SLC850101AB1`
  - Organización 1 descifrada: `ACTA-2019-001`
- Las tablas de auditoría y `Errores` omiten `IdentificadorFiscal` y `Documento`.

---

## 9.6 Comparación de planes de ejecución (índices)

Índices creados en SQL Server y en `Banco alimentos SemiFInal.sql`:

```sql
CREATE NONCLUSTERED INDEX IX_Donantes_Correo
ON Donantes(Correo);

CREATE NONCLUSTERED INDEX IX_Lotes_Alimento_Caducidad
ON Lotes(IdAlimento, Caducidad, IdLote)
INCLUDE (Existencia);
```

Resultados reales capturados con `SET SHOWPLAN_XML ON` (`node tests/comparar-planes.js`):

### Consulta 1: Selección FEFO en `Lotes` (`IdAlimento`, `Caducidad`, `IdLote`, `Existencia`)

```sql
SELECT IdLote, Caducidad, Existencia
FROM Lotes
WHERE IdAlimento = 1 AND Existencia > 0 AND Caducidad >= '2026-12-05'
ORDER BY Caducidad ASC, IdLote ASC;
```

| Escenario | Operadores del plan | Índice usado | Costo del subárbol | EstimateIO |
|---|---|---|---|---|
| **Sin índice** (Clustered Scan) | `Clustered Index Scan` + `Sort` | `PK__Lotes__...` | `0.0146691` | `0.0112613` |
| **Con `IX_Lotes_Alimento_Caducidad`** | `Index Seek` (covering) | `IX_Lotes_Alimento_Caducidad` | `0.00328479` | `0.003125` |

**Conclusión:** El índice compuesto con `INCLUDE (Existencia)` elimina tanto el recorrido completo (`Clustered Index Scan`) como el operador `Sort` en memoria, reduciendo el costo estimado del subárbol en **77.6%** (`4.47x` menor costo) y el I/O estimado en **72.2%**.

### Consulta 2: Búsqueda de donante por correo (`Donantes.Correo`)

```sql
SELECT IdDonante, Nombre, Correo
FROM Donantes
WHERE Correo = 'donativos@lacentral.com';
```

| Escenario | Operadores del plan | Índice usado | Costo del subárbol |
|---|---|---|---|
| **Sin índice** (Clustered Scan) | `Clustered Index Scan` | `PK__Donantes__...` | `0.0032864` |
| **Con `IX_Donantes_Correo`** | `Index Seek` + `Clustered Index Seek` (Key Lookup) | `IX_Donantes_Correo` | `0.00657038` |

**Análisis:** El índice `IX_Donantes_Correo` habilita búsqueda directa (`Index Seek`) por correo en lugar de recorrer toda la tabla. Con solo 4 filas (1 página de datos), el `Key Lookup` para recuperar `Nombre` hace que el costo puntual sea ligeramente mayor que leer 1 página completa, pero a medida que crece el padrón de donantes el `Index Seek` evita escanear cientos o miles de páginas.
