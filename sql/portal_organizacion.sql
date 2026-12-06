-- sql/portal_organizacion.sql
-- Portal de la organizacion beneficiaria.
-- Por que: una organizacion necesita capturar una solicitud con varios
-- renglones (alimento + cantidad) en una sola operacion atomica. El folio
-- unico se sigue generando con la SEQUENCE Seq_Folios a traves del DEFAULT
-- de Solicitudes.Folio, por lo que NO se requieren tablas nuevas.
--
-- Ejecutar una sola vez sobre la base de datos:
--   sqlcmd -S "localhost,1433" -U banco_app -P "..." -C -d BancoAlimentos_test -i sql/portal_organizacion.sql

IF OBJECT_ID('dbo.RegistrarSolicitudMulti', 'P') IS NOT NULL
    DROP PROCEDURE dbo.RegistrarSolicitudMulti;
GO

CREATE PROCEDURE dbo.RegistrarSolicitudMulti
    @IdOrganizacion INT,
    @DetallesJson NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        IF NOT EXISTS (SELECT 1 FROM Organizaciones WHERE IdOrganizacion = @IdOrganizacion)
            THROW 50001, 'La organizacion no existe', 1;

        IF @DetallesJson IS NULL OR ISJSON(@DetallesJson) = 0
            THROW 50002, 'Los renglones de la solicitud no son validos', 1;

        -- Normaliza los renglones: descarta cantidades invalidas y agrupa
        -- el mismo alimento para no guardar renglones duplicados.
        DECLARE @Renglones TABLE (IdAlimento INT, Cantidad INT);
        INSERT INTO @Renglones (IdAlimento, Cantidad)
        SELECT j.IdAlimento, SUM(j.Cantidad)
        FROM OPENJSON(@DetallesJson)
             WITH (IdAlimento INT '$.idAlimento', Cantidad INT '$.cantidad') AS j
        WHERE j.IdAlimento IS NOT NULL AND j.Cantidad > 0
        GROUP BY j.IdAlimento;

        IF NOT EXISTS (SELECT 1 FROM @Renglones)
            THROW 50003, 'La solicitud debe tener al menos un renglon valido', 1;

        IF EXISTS (
            SELECT 1 FROM @Renglones r
            LEFT JOIN Alimentos a ON a.IdAlimento = r.IdAlimento
            WHERE a.IdAlimento IS NULL)
            THROW 50004, 'Uno de los alimentos no existe', 1;

        BEGIN TRANSACTION;

            DECLARE @IdSolicitud INT, @Folio BIGINT;

            -- El folio se genera automaticamente con Seq_Folios.
            INSERT INTO Solicitudes (IdOrganizacion, Fecha, Estado)
            VALUES (@IdOrganizacion, GETDATE(), 'Pendiente');

            SET @IdSolicitud = SCOPE_IDENTITY();
            SELECT @Folio = Folio FROM Solicitudes WHERE IdSolicitud = @IdSolicitud;

            INSERT INTO DetalleSolicitudes (IdSolicitud, IdAlimento, Cantidad)
            SELECT @IdSolicitud, IdAlimento, Cantidad FROM @Renglones;

        COMMIT TRANSACTION;

        SELECT @IdSolicitud AS IdSolicitud, @Folio AS Folio;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;

        INSERT INTO Errores (Procedimiento, NumeroError, Mensaje)
        VALUES ('RegistrarSolicitudMulti', ERROR_NUMBER(), ERROR_MESSAGE());

        THROW;
    END CATCH
END
GO
