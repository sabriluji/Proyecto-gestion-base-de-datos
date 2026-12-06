-- sql/portal_donante.sql
-- MIGRACION: PORTAL DEL DONANTE
-- Por que: los donantes registrados desde la pagina publica necesitan una cuenta
-- de usuario vinculada a su registro en la tabla Donantes para consultar sus
-- donaciones y el destino de sus alimentos.
-- Tambien corrige el SP RegistrarDonante para que funcione con la columna IDENTITY.
USE BancoAlimentos_test;
GO

-- 1) Vinculo Usuarios -> Donantes (una cuenta de donante pertenece a un donante)
IF COL_LENGTH('Usuarios', 'IdDonante') IS NULL
BEGIN
    ALTER TABLE Usuarios ADD IdDonante INT NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Usuarios_Donantes')
BEGIN
    ALTER TABLE Usuarios
        ADD CONSTRAINT FK_Usuarios_Donantes
        FOREIGN KEY (IdDonante) REFERENCES Donantes(IdDonante);
END
GO

-- 2) SP de registro de donante sin exigir IdDonante (la columna es IDENTITY)
--    y devolviendo el identificador generado para poder crear la cuenta.
CREATE OR ALTER PROCEDURE RegistrarDonante
    @Nombre NVARCHAR(100),
    @Correo VARCHAR(150),
    @IdentificadorFiscal VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @Nuevo TABLE (IdDonante INT);

    OPEN SYMMETRIC KEY ClaveBanco
    DECRYPTION BY CERTIFICATE CertificadoBanco;

    INSERT INTO Donantes (Nombre, Correo, IdentificadorFiscal)
    OUTPUT INSERTED.IdDonante INTO @Nuevo
    VALUES (@Nombre, @Correo, ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), @IdentificadorFiscal));

    CLOSE SYMMETRIC KEY ClaveBanco;

    SELECT IdDonante FROM @Nuevo;
END
GO
