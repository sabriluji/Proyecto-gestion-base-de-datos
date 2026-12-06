# 6. Diagramas UML

## 6.1 Diagrama de Casos de Uso

La versión editable y exportada está en `docs/diagrams/casos-uso.drawio` (PNG/SVG). El siguiente esquema resume los mismos actores y casos.

```mermaid
flowchart LR
  admin([Administrador])
  alm([Almacenista])
  rep([Representante])
  don([Donante])
  vis([Visitante])

  subgraph Sistema
    UC1[Gestionar catálogos]
    UC2[Gestionar permisos]
    UC3[Acceder a campos cifrados]
    UC4[Consultar reportes]
    UC5[Recibir lote]
    UC6[Surtir solicitudes]
    UC7[Consultar origen de salida]
    UC8[Capturar solicitud]
    UC9[Consultar historial de organización]
    UC10[Registrarse como donante]
    UC11[Consultar mis donaciones]
    UC12[Registrar lote donado]
    UC13[Consultar organizaciones]
    UC14[Consultar almacén]
    UC15[Consultar trazabilidad]
    UC16[Consultar donantes]
  end

  admin --> UC1
  admin --> UC2
  admin --> UC3
  admin --> UC4
  alm --> UC5
  alm --> UC6
  alm --> UC7
  rep --> UC8
  rep --> UC9
  don --> UC10
  don --> UC11
  don --> UC12
  vis --> UC13
  vis --> UC14
  vis --> UC15
  vis --> UC16
```

## 6.2 Diagrama de Clases

Versión editable y exportada: `docs/diagrams/clases.drawio` (incluye la clase `Usuario` y las cardinalidades).

```mermaid
classDiagram
  class Donante {
    +int IdDonante
    +string Nombre
    +string Correo
    +binary IdentificadorFiscal
  }
  class Alimento {
    +int IdAlimento
    +string Nombre
    +string Unidad
  }
  class Lote {
    +int IdLote
    +int IdDonante
    +int IdAlimento
    +date Recepcion
    +date Caducidad
    +int Existencia
  }
  class Organizacion {
    +int IdOrganizacion
    +string Nombre
    +string Zona
    +binary Documento
  }
  class Solicitud {
    +int IdSolicitud
    +bigint Folio
    +int IdOrganizacion
    +date Fecha
    +string Estado
  }
  class DetalleSolicitud {
    +int IdDetalle
    +int IdSolicitud
    +int IdAlimento
    +int Cantidad
  }
  class SalidaLote {
    +int IdSalida
    +int IdDetalle
    +int IdLote
    +int Cantidad
    +datetime Fecha
  }
  class Usuario {
    +int IdUsuario
    +string Username
    +string PasswordHash
    +string Email
    +string Rol
    +int OrgId
    +int IdDonante
    +datetime FechaRegistro
  }

  Donante "1" --> "0..1" Usuario : tiene cuenta
  Organizacion "1" --> "*" Usuario : representa
  Donante "1" --> "*" Lote : dona
  Alimento "1" --> "*" Lote : clasifica
  Organizacion "1" --> "*" Solicitud : solicita
  Solicitud "1" --> "*" DetalleSolicitud : contiene
  Alimento "1" --> "*" DetalleSolicitud : requerido
  DetalleSolicitud "1" --> "*" SalidaLote : surtido por
  Lote "1" --> "*" SalidaLote : consume
```

## 6.3 Diagrama de Secuencia (surtido de una solicitud)

Versión editable y exportada: `docs/diagrams/secuencia.drawio` (líneas de vida, mensajes, BEGIN TRANSACTION y COMMIT).

```mermaid
sequenceDiagram
  participant Rep as Representante
  participant UI as App Web
  participant API as Node.js/Express
  participant DB as SQL Server
  participant Alm as Almacenista

  Rep->>UI: Captura solicitud (org, alimento, cantidad)
  UI->>API: POST /api/portal-organizacion/solicitudes
  API->>DB: EXEC RegistrarSolicitudMulti
  DB-->>API: OK (folio generado por Seq_Folios)
  API-->>UI: Solicitud registrada
  Alm->>UI: Surtir solicitud
  UI->>API: POST /api/solicitudes/:id/surtir
  API->>DB: BEGIN TRANSACTION
  loop Por cada renglón
    API->>DB: SELECT lotes elegibles (caducidad, existencia) ORDER BY caducidad, IdLote
    DB-->>API: Lotes
    loop Consumo FEFO
      API->>DB: INSERT SalidasLote
      API->>DB: UPDATE Lotes SET Existencia -= cantidad
    end
  end
  API->>DB: UPDATE Solicitudes SET Estado='Confirmada'
  API->>DB: COMMIT
  DB-->>API: OK
  API-->>UI: Surtida y confirmada
```