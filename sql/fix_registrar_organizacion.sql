USE BancoAlimentos_test;
GO
CREATE OR ALTER PROCEDURE RegistrarOrganizacion
    @Nombre NVARCHAR(120),
    @Zona NVARCHAR(80),
    @Documento VARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Nueva TABLE (IdOrganizacion INT);
    OPEN SYMMETRIC KEY ClaveBanco DECRYPTION BY CERTIFICATE CertificadoBanco;
    INSERT INTO Organizaciones (Nombre, Zona, Documento)
    OUTPUT INSERTED.IdOrganizacion INTO @Nueva
    VALUES (@Nombre, @Zona, ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), @Documento));
    CLOSE SYMMETRIC KEY ClaveBanco;
    SELECT IdOrganizacion FROM @Nueva;
END
GO
