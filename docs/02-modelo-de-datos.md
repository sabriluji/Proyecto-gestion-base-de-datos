# 2. Modelo de datos

Tablas base (PK = clave primaria, FK = clave foránea):

| Tabla | Campos principales | Propósito |
|---|---|---|
| Donantes | IdDonante (PK), Nombre, Correo, IdentificadorFiscal (cifrado) | Origen de los alimentos |
| Alimentos | IdAlimento (PK), Nombre, Unidad | Unidad de inventario |
| Lotes | IdLote (PK), IdDonante (FK), IdAlimento (FK), Recepcion, Caducidad, Existencia | Entradas y disponibilidad por lote |
| Organizaciones | IdOrganizacion (PK), Nombre, Zona, Documento (cifrado) | Beneficiarias |
| Solicitudes | IdSolicitud (PK), Folio (UNIQUE, SEQUENCE), IdOrganizacion (FK), Fecha, Estado | Cabecera de solicitud |
| DetalleSolicitudes | IdDetalle (PK), IdSolicitud (FK), IdAlimento (FK), Cantidad | Renglones solicitados |
| SalidasLote | IdSalida (PK), IdDetalle (FK), IdLote (FK), Cantidad, Fecha | Lotes que surtieron cada renglón |

Además se incluyen tablas de auditoría (eliminación, inserción, actualización) por entidad y la tabla `Errores`.

Folios se generan con `SEQUENCE Seq_Folios` (inicia en 1000). El cifrado usa MASTER KEY, CERTIFICATE y SYMMETRIC KEY (AES_256) para `Donantes.IdentificadorFiscal` y `Organizaciones.Documento`.