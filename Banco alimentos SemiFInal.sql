CREATE DATABASE BancoAlimentos_test
USE BancoAlimentos_test

DROP TABLE IF EXISTS Usuarios
DROP TABLE IF EXISTS SalidasLote
DROP TABLE IF EXISTS DetalleSolicitudes
DROP TABLE IF EXISTS Solicitudes
DROP TABLE IF EXISTS Lotes
DROP TABLE IF EXISTS Organizaciones
DROP TABLE IF EXISTS Alimentos
DROP TABLE IF EXISTS Donantes

--SEQUENCE para generar los folios de las solicitudes
CREATE SEQUENCE Seq_Folios
AS BIGINT
START WITH 1000
INCREMENT BY 1;


CREATE TABLE Donantes (
	IdDonante INT IDENTITY(1,1) PRIMARY KEY,
	Nombre NVARCHAR(100) NOT NULL,
	Correo VARCHAR(150),
	IdentificadorFiscal VARBINARY(8000)
);

CREATE TABLE Alimentos (
	IdAlimento INT IDENTITY(1,1) PRIMARY KEY,
	Nombre NVARCHAR(100) NOT NULL,
	Unidad VARCHAR(15) NOT NULL
);

CREATE TABLE Lotes (
	IdLote INT IDENTITY(1,1) PRIMARY KEY,
	IdDonante INT NOT NULL,
	IdAlimento INT NOT NULL,
	Recepcion DATE NOT NULL DEFAULT GETDATE(),
	Caducidad DATE NOT NULL,
	Existencia INT NOT NULL CHECK(Existencia >= 0),
	FOREIGN KEY (IdDonante) REFERENCES Donantes(IdDonante),
	FOREIGN KEY (IdAlimento) REFERENCES Alimentos(IdAlimento),
	CHECK(Caducidad >= Recepcion)
);

CREATE TABLE Organizaciones (
	IdOrganizacion INT IDENTITY(1,1) PRIMARY KEY,
	Nombre NVARCHAR(120) NOT NULL,
	Zona NVARCHAR(80) NOT NULL,
	Documento VARBINARY(8000)
);

--Cuentas de acceso al sistema (contrasenas hasheadas con bcrypt desde la app)
CREATE TABLE Usuarios (
	IdUsuario INT IDENTITY(1,1) PRIMARY KEY,
	Username VARCHAR(50) NOT NULL UNIQUE,
	PasswordHash VARCHAR(255) NOT NULL,
	Email VARCHAR(150),
	Rol VARCHAR(20) NOT NULL CHECK (Rol IN ('Administrador', 'Almacenista', 'Representante', 'Donante')),
	OrgId INT NULL,
	IdDonante INT NULL,
	FechaRegistro DATETIME DEFAULT GETDATE(),
	FOREIGN KEY (OrgId) REFERENCES Organizaciones(IdOrganizacion),
	FOREIGN KEY (IdDonante) REFERENCES Donantes(IdDonante)
);

CREATE TABLE Solicitudes (
	IdSolicitud INT IDENTITY(1,1) PRIMARY KEY,
	Folio BIGINT UNIQUE NOT NULL DEFAULT (NEXT VALUE FOR Seq_Folios),
	IdOrganizacion INT NOT NULL,
	Fecha DATE NOT NULL DEFAULT GETDATE(),
	Estado VARCHAR(20) NOT NULL DEFAULT 'Pendiente' CHECK(Estado IN ('Pendiente', 'Confirmada', 'Cancelada')),
	FOREIGN KEY (IdOrganizacion) REFERENCES Organizaciones(IdOrganizacion)
);

CREATE TABLE DetalleSolicitudes (
	IdDetalle INT IDENTITY(1,1) PRIMARY KEY,
	IdSolicitud INT NOT NULL,
	IdAlimento INT NOT NULL,
	Cantidad INT NOT NULL CHECK(Cantidad > 0),
	FOREIGN KEY (IdSolicitud) REFERENCES Solicitudes(IdSolicitud),
	FOREIGN KEY (IdAlimento) REFERENCES Alimentos(IdAlimento)
);

CREATE TABLE SalidasLote (
	IdSalida INT IDENTITY(1,1) PRIMARY KEY,
	IdDetalle INT NOT NULL,
	IdLote INT NOT NULL,
	Cantidad INT NOT NULL CHECK(Cantidad > 0),
	Fecha DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
	FOREIGN KEY (IdDetalle) REFERENCES DetalleSolicitudes(IdDetalle),
	FOREIGN KEY (IdLote) REFERENCES Lotes(IdLote)
);

--Cifrado
CREATE MASTER KEY
ENCRYPTION BY PASSWORD = 'BancoAlimentos2026$$Fuerte'

CREATE CERTIFICATE CertificadoBanco
WITH SUBJECT = 'Certificado para cifrar datos del banco de alimentos'

CREATE SYMMETRIC KEY ClaveBanco
WITH ALGORITHM = AES_256
ENCRYPTION BY CERTIFICATE CertificadoBanco


--Datos prueba
OPEN SYMMETRIC KEY ClaveBanco
DECRYPTION BY CERTIFICATE CertificadoBanco

--Donantes
INSERT INTO Donantes(Nombre, Correo, IdentificadorFiscal) VALUES
('Supermercado La Central', 'donaciones@lacentral.com', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'SLC850101AB1')),
('Panaderia El Trigo', 'contacto@eltrigo.com', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'PET900202CD2')),
('Granja San Jose', 'granja@sanjose.com', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'GSJ950303EF3')),
('Lacteos del Valle', 'ventas@lacteosvalle.com', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'LDV000404GH4'));

SELECT * FROM Donantes

--Alimentos
INSERT INTO Alimentos(Nombre, Unidad) VALUES
('Arroz', 'kg'),
('Frijol', 'kg'),
('Leche', 'litro'),
('Pan de caja', 'pieza'),
('Atun enlatado', 'lata'),
('Manzana', 'kg');

--Organizaciones
INSERT INTO Organizaciones(Nombre, Zona, Documento) VALUES
('Comedor Comunitario Norte', 'Norte', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'ACTA-2019-001')),
('Casa Hogar Esperanza', 'Sur', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'ACTA-2020-045')),
('Albergue Centro', 'Centro', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'ACTA-2018-112')),
('Asilo Buen Pastor', 'Norte', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'ACTA-2021-009'));

CLOSE SYMMETRIC KEY ClaveBanco

--Lotes (fechas de recepcion y caducidad validas)
INSERT INTO Lotes(IdDonante, IdAlimento, Recepcion, Caducidad, Existencia) VALUES
(1, 1, '2025-11-10', '2027-06-30', 50),
(1, 2, '2025-12-05', '2027-02-28', 30),
(2, 4, '2026-01-15', '2026-01-20', 40),
(3, 3, '2026-10-01', '2026-11-20', 25),
(4, 3, '2026-10-20', '2027-01-31', 60),
(1, 2, '2026-11-01', '2027-06-30', 100),
(3, 1, '2026-11-05', '2027-03-31', 80);

SELECT * FROM Donantes
SELECT * FROM Alimentos
SELECT * FROM Organizaciones
SELECT * FROM Lotes

--************************************************************
--AUDITORIA (Operacion, Fecha, Usuario y valores anteriores/nuevos)
--Los campos cifrados (IdentificadorFiscal y Documento) se omiten
--************************************************************

--ELIMINACION
CREATE TABLE DonanteEliminado(
	IdEliminacion INT IDENTITY(1,1) PRIMARY KEY,
	IdDonante INT,
	Nombre NVARCHAR(100),
	Correo VARCHAR(150),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'DELETE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaEliminacion DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_eli_DonanteEliminado
ON Donantes
AFTER DELETE
AS
BEGIN
	INSERT INTO DonanteEliminado(IdDonante, Nombre, Correo, Operacion, Usuario)
	SELECT IdDonante, Nombre, Correo, 'DELETE', SUSER_SNAME()
	FROM deleted
END

--Prueba de eliminacion de donante
OPEN SYMMETRIC KEY ClaveBanco
DECRYPTION BY CERTIFICATE CertificadoBanco

INSERT INTO Donantes(Nombre, Correo, IdentificadorFiscal) VALUES
('Supermercado La Walmart', 'donaciones@walmart.com', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'SLC850202AB1'));

DELETE FROM Donantes
WHERE IdDonante = SCOPE_IDENTITY()

CLOSE SYMMETRIC KEY ClaveBanco

SELECT * FROM DonanteEliminado

CREATE TABLE AlimentoEliminado(
	IdEliminacion INT IDENTITY(1,1) PRIMARY KEY,
	IdAlimento INT,
	Nombre NVARCHAR(100),
	Unidad VARCHAR(15),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'DELETE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaEliminacion DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_eli_AlimentoEliminado
ON Alimentos
AFTER DELETE
AS
BEGIN
	INSERT INTO AlimentoEliminado(IdAlimento, Nombre, Unidad, Operacion, Usuario)
	SELECT IdAlimento, Nombre, Unidad, 'DELETE', SUSER_SNAME()
	FROM deleted
END

--Prueba de eliminacion de alimento
INSERT INTO Alimentos(Nombre, Unidad) VALUES
('Azucar', 'kg');

DELETE FROM Alimentos
WHERE IdAlimento = SCOPE_IDENTITY()

SELECT * FROM AlimentoEliminado

CREATE TABLE OrganizacionEliminada(
	IdEliminacion INT IDENTITY(1,1) PRIMARY KEY,
	IdOrganizacion INT,
	Nombre NVARCHAR(120),
	Zona NVARCHAR(80),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'DELETE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaEliminacion DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_eli_OrganizacionEliminada
ON Organizaciones
AFTER DELETE
AS
BEGIN
	INSERT INTO OrganizacionEliminada(IdOrganizacion, Nombre, Zona, Operacion, Usuario)
	SELECT IdOrganizacion, Nombre, Zona, 'DELETE', SUSER_SNAME()
	FROM deleted
END

--Prueba de eliminacion de organizacion
OPEN SYMMETRIC KEY ClaveBanco
DECRYPTION BY CERTIFICATE CertificadoBanco

INSERT INTO Organizaciones(Nombre, Zona, Documento) VALUES
('Donantes anonimos', 'Norte', ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), 'ACTA-2025-109'));

DELETE FROM Organizaciones
WHERE IdOrganizacion = SCOPE_IDENTITY()

CLOSE SYMMETRIC KEY ClaveBanco

SELECT * FROM OrganizacionEliminada


CREATE TABLE LoteEliminado(
	IdEliminacion INT IDENTITY(1,1) PRIMARY KEY,
	IdLote INT,
	IdDonante INT,
	IdAlimento INT,
	Recepcion DATE,
	Caducidad DATE,
	Existencia INT,
	Operacion VARCHAR(10) NOT NULL DEFAULT 'DELETE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaEliminacion DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_eli_LoteEliminado
ON Lotes
AFTER DELETE
AS
BEGIN
	INSERT INTO LoteEliminado(IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia, Operacion, Usuario)
	SELECT IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia, 'DELETE', SUSER_SNAME()
	FROM deleted
END

--Prueba de eliminacion de lote (fecha valida: 2027-04-30)
INSERT INTO Lotes(IdDonante, IdAlimento, Recepcion, Caducidad, Existencia) VALUES
(3, 1, '2026-12-05', '2027-04-30', 70);

DELETE FROM Lotes
WHERE IdLote = SCOPE_IDENTITY()

SELECT * FROM LoteEliminado

CREATE TABLE SolicitudEliminada(
	IdEliminacion INT IDENTITY(1,1) PRIMARY KEY,
	IdSolicitud INT,
	Folio BIGINT,
	IdOrganizacion INT,
	Fecha DATE,
	Estado VARCHAR(20),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'DELETE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaEliminacion DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_eli_SolicitudEliminada
ON Solicitudes
AFTER DELETE
AS
BEGIN
	INSERT INTO SolicitudEliminada(IdSolicitud, Folio, IdOrganizacion, Fecha, Estado, Operacion, Usuario)
	SELECT IdSolicitud, Folio, IdOrganizacion, Fecha, Estado, 'DELETE', SUSER_SNAME()
	FROM deleted
END

--Prueba de eliminacion de solicitud (columnas y fecha validas)
INSERT INTO Solicitudes(IdOrganizacion, Fecha, Estado) VALUES
(1, '2026-12-05', 'Pendiente');

DELETE FROM Solicitudes
WHERE IdSolicitud = SCOPE_IDENTITY()

SELECT * FROM SolicitudEliminada

CREATE TABLE DetalleEliminado(
	IdEliminacion INT IDENTITY(1,1) PRIMARY KEY,
	IdDetalle INT,
	IdSolicitud INT,
	IdAlimento INT,
	Cantidad INT,
	Operacion VARCHAR(10) NOT NULL DEFAULT 'DELETE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaEliminacion DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_eli_DetalleEliminado
ON DetalleSolicitudes
AFTER DELETE
AS
BEGIN
	INSERT INTO DetalleEliminado(IdDetalle, IdSolicitud, IdAlimento, Cantidad, Operacion, Usuario)
	SELECT IdDetalle, IdSolicitud, IdAlimento, Cantidad, 'DELETE', SUSER_SNAME()
	FROM deleted
END

SELECT * FROM DetalleEliminado

CREATE TABLE SalidaEliminada(
	IdEliminacion INT IDENTITY(1,1) PRIMARY KEY,
	IdSalida INT,
	IdDetalle INT,
	IdLote INT,
	Cantidad INT,
	Fecha DATETIME2,
	Operacion VARCHAR(10) NOT NULL DEFAULT 'DELETE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaEliminacion DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_eli_SalidaEliminada
ON SalidasLote
AFTER DELETE
AS
BEGIN
	INSERT INTO SalidaEliminada(IdSalida, IdDetalle, IdLote, Cantidad, Fecha, Operacion, Usuario)
	SELECT IdSalida, IdDetalle, IdLote, Cantidad, Fecha, 'DELETE', SUSER_SNAME()
	FROM deleted
END

SELECT * FROM SalidaEliminada

--INSERCION
CREATE TABLE DonanteAgregado(
	IdInsert INT IDENTITY(1,1) PRIMARY KEY,
	IdDonante INT,
	Nombre NVARCHAR(100),
	Correo VARCHAR(150),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'INSERT',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaInsert DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_ins_DonanteAgregado
ON Donantes
AFTER INSERT
AS
BEGIN
	INSERT INTO DonanteAgregado(IdDonante, Nombre, Correo, Operacion, Usuario)
	SELECT IdDonante, Nombre, Correo, 'INSERT', SUSER_SNAME()
	FROM inserted
END

SELECT * FROM DonanteAgregado

CREATE TABLE AlimentoAgregado(
	IdInsert INT IDENTITY(1,1) PRIMARY KEY,
	IdAlimento INT,
	Nombre NVARCHAR(100),
	Unidad VARCHAR(15),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'INSERT',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaInsert DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_ins_AlimentoAgregado
ON Alimentos
AFTER INSERT
AS
BEGIN
	INSERT INTO AlimentoAgregado(IdAlimento, Nombre, Unidad, Operacion, Usuario)
	SELECT IdAlimento, Nombre, Unidad, 'INSERT', SUSER_SNAME()
	FROM inserted
END

SELECT * FROM AlimentoAgregado

CREATE TABLE OrganizacionAgregada(
	IdInsert INT IDENTITY(1,1) PRIMARY KEY,
	IdOrganizacion INT,
	Nombre NVARCHAR(120),
	Zona NVARCHAR(80),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'INSERT',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaInsert DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_ins_OrganizacionAgregada
ON Organizaciones
AFTER INSERT
AS
BEGIN
	INSERT INTO OrganizacionAgregada(IdOrganizacion, Nombre, Zona, Operacion, Usuario)
	SELECT IdOrganizacion, Nombre, Zona, 'INSERT', SUSER_SNAME()
	FROM inserted
END

SELECT * FROM OrganizacionAgregada

CREATE TABLE LoteAgregado(
	IdInsert INT IDENTITY(1,1) PRIMARY KEY,
	IdLote INT,
	IdDonante INT,
	IdAlimento INT,
	Recepcion DATE,
	Caducidad DATE,
	Existencia INT,
	Operacion VARCHAR(10) NOT NULL DEFAULT 'INSERT',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaInsert DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_ins_LoteAgregado
ON Lotes
AFTER INSERT
AS
BEGIN
	INSERT INTO LoteAgregado(IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia, Operacion, Usuario)
	SELECT IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia, 'INSERT', SUSER_SNAME()
	FROM inserted
END

SELECT * FROM LoteAgregado

CREATE TABLE SolicitudAgregada(
	IdInsert INT IDENTITY(1,1) PRIMARY KEY,
	IdSolicitud INT,
	Folio BIGINT,
	IdOrganizacion INT,
	Fecha DATE,
	Estado VARCHAR(20),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'INSERT',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaInsert DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_ins_SolicitudAgregada
ON Solicitudes
AFTER INSERT
AS
BEGIN
	INSERT INTO SolicitudAgregada(IdSolicitud, Folio, IdOrganizacion, Fecha, Estado, Operacion, Usuario)
	SELECT IdSolicitud, Folio, IdOrganizacion, Fecha, Estado, 'INSERT', SUSER_SNAME()
	FROM inserted
END

SELECT * FROM SolicitudAgregada

CREATE TABLE DetalleAgregado(
	IdInsert INT IDENTITY(1,1) PRIMARY KEY,
	IdDetalle INT,
	IdSolicitud INT,
	IdAlimento INT,
	Cantidad INT,
	Operacion VARCHAR(10) NOT NULL DEFAULT 'INSERT',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaInsert DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_ins_DetalleAgregado
ON DetalleSolicitudes
AFTER INSERT
AS
BEGIN
	INSERT INTO DetalleAgregado(IdDetalle, IdSolicitud, IdAlimento, Cantidad, Operacion, Usuario)
	SELECT IdDetalle, IdSolicitud, IdAlimento, Cantidad, 'INSERT', SUSER_SNAME()
	FROM inserted
END

SELECT * FROM DetalleAgregado

CREATE TABLE SalidaAgregada(
	IdInsert INT IDENTITY(1,1) PRIMARY KEY,
	IdSalida INT,
	IdDetalle INT,
	IdLote INT,
	Cantidad INT,
	Fecha DATETIME2,
	Operacion VARCHAR(10) NOT NULL DEFAULT 'INSERT',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaInsert DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_ins_SalidaAgregada
ON SalidasLote
AFTER INSERT
AS
BEGIN
	INSERT INTO SalidaAgregada(IdSalida, IdDetalle, IdLote, Cantidad, Fecha, Operacion, Usuario)
	SELECT IdSalida, IdDetalle, IdLote, Cantidad, Fecha, 'INSERT', SUSER_SNAME()
	FROM inserted
END

SELECT * FROM SalidaAgregada

--ACTUALIZACION
CREATE TABLE DonanteActualizado(
	IdAct INT IDENTITY(1,1) PRIMARY KEY,
	IdDonante INT,
	Nombre_Ant NVARCHAR(100),
	Correo_Ant VARCHAR(150),
	Nombre_Nuevo NVARCHAR(100),
	Correo_Nuevo VARCHAR(150),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'UPDATE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaAct DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_upd_DonanteActualizado
ON Donantes
AFTER UPDATE
AS
BEGIN
	INSERT INTO DonanteActualizado(IdDonante, Nombre_Ant, Correo_Ant, Nombre_Nuevo, Correo_Nuevo, Operacion, Usuario)
	SELECT inserted.IdDonante, deleted.Nombre, deleted.Correo, inserted.Nombre, inserted.Correo, 'UPDATE', SUSER_SNAME()
	FROM inserted
	INNER JOIN deleted
	ON inserted.IdDonante = deleted.IdDonante
END

SELECT * FROM DonanteActualizado

CREATE TABLE AlimentoActualizado(
	IdAct INT IDENTITY(1,1) PRIMARY KEY,
	IdAlimento INT,
	Nombre_Ant NVARCHAR(100),
	Unidad_Ant VARCHAR(15),
	Nombre_Nuevo NVARCHAR(100),
	Unidad_Nueva VARCHAR(15),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'UPDATE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaAct DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_upd_AlimentoActualizado
ON Alimentos
AFTER UPDATE
AS
BEGIN
	INSERT INTO AlimentoActualizado(IdAlimento, Nombre_Ant, Unidad_Ant, Nombre_Nuevo, Unidad_Nueva, Operacion, Usuario)
	SELECT inserted.IdAlimento, deleted.Nombre, deleted.Unidad, inserted.Nombre, inserted.Unidad, 'UPDATE', SUSER_SNAME()
	FROM inserted
	INNER JOIN deleted
	ON inserted.IdAlimento = deleted.IdAlimento
END

SELECT * FROM AlimentoActualizado

CREATE TABLE OrganizacionActualizada(
	IdAct INT IDENTITY(1,1) PRIMARY KEY,
	IdOrganizacion INT,
	Nombre_Ant NVARCHAR(120),
	Zona_Ant NVARCHAR(80),
	Nombre_Nuevo NVARCHAR(120),
	Zona_Nueva NVARCHAR(80),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'UPDATE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaAct DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_upd_OrganizacionActualizada
ON Organizaciones
AFTER UPDATE
AS
BEGIN
	INSERT INTO OrganizacionActualizada(IdOrganizacion, Nombre_Ant, Zona_Ant, Nombre_Nuevo, Zona_Nueva, Operacion, Usuario)
	SELECT inserted.IdOrganizacion, deleted.Nombre, deleted.Zona, inserted.Nombre, inserted.Zona, 'UPDATE', SUSER_SNAME()
	FROM inserted
	INNER JOIN deleted
	ON inserted.IdOrganizacion = deleted.IdOrganizacion
END

SELECT * FROM OrganizacionActualizada

CREATE TABLE LoteActualizado(
	IdAct INT IDENTITY(1,1) PRIMARY KEY,
	IdLote INT,
	IdDonante_Ant INT,
	IdAlimento_Ant INT,
	Caducidad_Ant DATE,
	Existencia_Ant INT,
	IdDonante_Nuevo INT,
	IdAlimento_Nuevo INT,
	Caducidad_Nueva DATE,
	Existencia_Nueva INT,
	Operacion VARCHAR(10) NOT NULL DEFAULT 'UPDATE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaAct DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_upd_LoteActualizado
ON Lotes
AFTER UPDATE
AS
BEGIN
	INSERT INTO LoteActualizado(IdLote, IdDonante_Ant, IdAlimento_Ant, Caducidad_Ant, Existencia_Ant, IdDonante_Nuevo, IdAlimento_Nuevo, Caducidad_Nueva, Existencia_Nueva, Operacion, Usuario)
	SELECT inserted.IdLote, deleted.IdDonante, deleted.IdAlimento, deleted.Caducidad, deleted.Existencia, inserted.IdDonante, inserted.IdAlimento, inserted.Caducidad, inserted.Existencia, 'UPDATE', SUSER_SNAME()
	FROM inserted
	INNER JOIN deleted
	ON inserted.IdLote = deleted.IdLote
END

SELECT * FROM LoteActualizado

CREATE TABLE SolicitudActualizada(
	IdAct INT IDENTITY(1,1) PRIMARY KEY,
	IdSolicitud INT,
	Folio BIGINT,
	IdOrganizacion_Ant INT,
	Estado_Ant VARCHAR(20),
	IdOrganizacion_Nuevo INT,
	Estado_Nuevo VARCHAR(20),
	Operacion VARCHAR(10) NOT NULL DEFAULT 'UPDATE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaAct DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_upd_SolicitudActualizada
ON Solicitudes
AFTER UPDATE
AS
BEGIN
	INSERT INTO SolicitudActualizada(IdSolicitud, Folio, IdOrganizacion_Ant, Estado_Ant, IdOrganizacion_Nuevo, Estado_Nuevo, Operacion, Usuario)
	SELECT inserted.IdSolicitud, inserted.Folio, deleted.IdOrganizacion, deleted.Estado, inserted.IdOrganizacion, inserted.Estado, 'UPDATE', SUSER_SNAME()
	FROM inserted
	INNER JOIN deleted
	ON inserted.IdSolicitud = deleted.IdSolicitud
END

SELECT * FROM SolicitudActualizada

CREATE TABLE DetalleActualizado(
	IdAct INT IDENTITY(1,1) PRIMARY KEY,
	IdDetalle INT,
	IdSolicitud INT,
	IdAlimento_Ant INT,
	Cantidad_Ant INT,
	IdAlimento_Nuevo INT,
	Cantidad_Nueva INT,
	Operacion VARCHAR(10) NOT NULL DEFAULT 'UPDATE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaAct DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_upd_DetalleActualizado
ON DetalleSolicitudes
AFTER UPDATE
AS
BEGIN
	INSERT INTO DetalleActualizado(IdDetalle, IdSolicitud, IdAlimento_Ant, Cantidad_Ant, IdAlimento_Nuevo, Cantidad_Nueva, Operacion, Usuario)
	SELECT inserted.IdDetalle, inserted.IdSolicitud, deleted.IdAlimento, deleted.Cantidad, inserted.IdAlimento, inserted.Cantidad, 'UPDATE', SUSER_SNAME()
	FROM inserted
	INNER JOIN deleted
	ON inserted.IdDetalle = deleted.IdDetalle
END

SELECT * FROM DetalleActualizado

CREATE TABLE SalidaActualizada(
	IdAct INT IDENTITY(1,1) PRIMARY KEY,
	IdSalida INT,
	IdDetalle_Ant INT,
	IdLote_Ant INT,
	Cantidad_Ant INT,
	IdDetalle_Nuevo INT,
	IdLote_Nuevo INT,
	Cantidad_Nueva INT,
	Operacion VARCHAR(10) NOT NULL DEFAULT 'UPDATE',
	Usuario NVARCHAR(128) NOT NULL DEFAULT SUSER_SNAME(),
	FechaAct DATETIME DEFAULT GETDATE()
);

CREATE TRIGGER trg_upd_SalidaActualizada
ON SalidasLote
AFTER UPDATE
AS
BEGIN
	INSERT INTO SalidaActualizada(IdSalida, IdDetalle_Ant, IdLote_Ant, Cantidad_Ant, IdDetalle_Nuevo, IdLote_Nuevo, Cantidad_Nueva, Operacion, Usuario)
	SELECT inserted.IdSalida, deleted.IdDetalle, deleted.IdLote, deleted.Cantidad, inserted.IdDetalle, inserted.IdLote, inserted.Cantidad, 'UPDATE', SUSER_SNAME()
	FROM inserted
	INNER JOIN deleted
	ON inserted.IdSalida = deleted.IdSalida
END

SELECT * FROM SalidaActualizada


--************************************************************
--VALIDAR SALIDAS (lote vigente y mismo alimento que el renglon)
--************************************************************
CREATE TRIGGER trg_val_SalidasLote
ON SalidasLote
AFTER INSERT, UPDATE
AS
BEGIN
	--1) El lote debe estar vigente en la fecha de salida
	IF EXISTS (
		SELECT 1 FROM inserted
		INNER JOIN Lotes
		ON inserted.IdLote = Lotes.IdLote
		WHERE Lotes.Caducidad < CAST(inserted.Fecha AS DATE)
	)
	BEGIN
		ROLLBACK TRANSACTION;
		THROW 50002, 'El lote esta caducado y no es elegible', 1;
	END

	--2) La salida debe corresponder al mismo alimento del renglon solicitado
	IF EXISTS (
		SELECT 1 FROM inserted
		INNER JOIN Lotes
		ON inserted.IdLote = Lotes.IdLote
		INNER JOIN DetalleSolicitudes
		ON inserted.IdDetalle = DetalleSolicitudes.IdDetalle
		WHERE Lotes.IdAlimento <> DetalleSolicitudes.IdAlimento
	)
	BEGIN
		ROLLBACK TRANSACTION;
		THROW 50004, 'La salida no corresponde al alimento solicitado', 1;
	END
END

--Tabla para registrar los errores que capturan los procedimientos
CREATE TABLE Errores (
	IdError INT IDENTITY(1,1) PRIMARY KEY,
	Procedimiento NVARCHAR(100),
	NumeroError INT,
	Mensaje NVARCHAR(500),
	Fecha DATETIME DEFAULT GETDATE()
);


--************************************************************
--PROCEDIMIENTOS ALMACENADOS
--************************************************************

--Recibir un lote (Almacenista)
CREATE PROCEDURE RecibirLote
	@IdDonante INT,
	@IdAlimento INT,
	@Caducidad DATE,
	@Existencia INT
AS
BEGIN
	BEGIN TRY
		BEGIN TRANSACTION;
			IF @Existencia <= 0
				THROW 50003, 'La existencia debe ser un entero positivo', 1;

			IF @Caducidad < CAST(GETDATE() AS DATE)
				THROW 50006, 'La caducidad no puede ser anterior a la fecha de recepcion', 1;

			INSERT INTO Lotes(IdDonante, IdAlimento, Recepcion, Caducidad, Existencia)
			VALUES (@IdDonante, @IdAlimento, CAST(GETDATE() AS DATE), @Caducidad, @Existencia);
		COMMIT TRANSACTION;
		PRINT 'Lote recibido';
	END TRY
	BEGIN CATCH
		IF @@TRANCOUNT > 0
			ROLLBACK TRANSACTION;

		INSERT INTO Errores(Procedimiento, NumeroError, Mensaje)
		VALUES ('RecibirLote', ERROR_NUMBER(), ERROR_MESSAGE());

		THROW;
	END CATCH
END

EXEC RecibirLote @IdDonante = 2, @IdAlimento = 1, @Caducidad = '2026-12-25', @Existencia = 35
EXEC RecibirLote @IdDonante = 4, @IdAlimento = 3, @Caducidad = '2027-12-10', @Existencia = 20

SELECT * FROM Lotes
SELECT * FROM LoteAgregado


--Registrar una solicitud con su primer renglon (Representante)
--El folio se genera solo con la SEQUENCE
CREATE PROCEDURE RegistrarSolicitud
	@IdOrganizacion INT,
	@IdAlimento INT,
	@Cantidad INT
AS
BEGIN
	BEGIN TRY
		BEGIN TRANSACTION;
			IF @Cantidad <= 0
				THROW 50007, 'La cantidad debe ser un entero positivo', 1;

			DECLARE @IdSolicitud INT;

			-- El folio se genera solo con el DEFAULT de Seq_Folios.
			INSERT INTO Solicitudes(IdOrganizacion, Fecha, Estado)
			VALUES (@IdOrganizacion, CAST(GETDATE() AS DATE), 'Pendiente');

			SET @IdSolicitud = SCOPE_IDENTITY();

			INSERT INTO DetalleSolicitudes(IdSolicitud, IdAlimento, Cantidad)
			VALUES (@IdSolicitud, @IdAlimento, @Cantidad);
		COMMIT TRANSACTION;
		PRINT 'Solicitud registrada';
	END TRY
	BEGIN CATCH
		IF @@TRANCOUNT > 0
			ROLLBACK TRANSACTION;

		INSERT INTO Errores(Procedimiento, NumeroError, Mensaje)
		VALUES ('RegistrarSolicitud', ERROR_NUMBER(), ERROR_MESSAGE());

		THROW;
	END CATCH
END


--Registrar una solicitud con varios renglones (Portal de la organizacion)
--El folio se genera solo con la SEQUENCE. Los renglones llegan como JSON:
--[{"idAlimento":1,"cantidad":25},{"idAlimento":3,"cantidad":12}]
CREATE PROCEDURE RegistrarSolicitudMulti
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

			DECLARE @IdSolicitudMulti INT, @Folio BIGINT;

			INSERT INTO Solicitudes (IdOrganizacion, Fecha, Estado)
			VALUES (@IdOrganizacion, CAST(GETDATE() AS DATE), 'Pendiente');

			SET @IdSolicitudMulti = SCOPE_IDENTITY();
			SELECT @Folio = Folio FROM Solicitudes WHERE IdSolicitud = @IdSolicitudMulti;

			INSERT INTO DetalleSolicitudes (IdSolicitud, IdAlimento, Cantidad)
			SELECT @IdSolicitudMulti, IdAlimento, Cantidad FROM @Renglones;

		COMMIT TRANSACTION;

		SELECT @IdSolicitudMulti AS IdSolicitud, @Folio AS Folio;
	END TRY
	BEGIN CATCH
		IF @@TRANCOUNT > 0
			ROLLBACK TRANSACTION;

		INSERT INTO Errores (Procedimiento, NumeroError, Mensaje)
		VALUES ('RegistrarSolicitudMulti', ERROR_NUMBER(), ERROR_MESSAGE());

		THROW;
	END CATCH
END


--Consultar lote elegible por caducidad (FEFO)
CREATE PROCEDURE LotePorCaducidad
	@IdAlimento INT
AS
BEGIN
	BEGIN TRANSACTION;
		SELECT TOP 1 Lotes.IdLote, Alimentos.Nombre AS Alimento, Lotes.Caducidad, Lotes.Existencia, Donantes.Nombre AS Donante
		FROM Lotes
		INNER JOIN Alimentos
		ON Lotes.IdAlimento = Alimentos.IdAlimento
		INNER JOIN Donantes
		ON Lotes.IdDonante = Donantes.IdDonante
		WHERE Lotes.IdAlimento = @IdAlimento
			AND Lotes.Existencia > 0
			AND Lotes.Caducidad >= CAST(GETDATE() AS DATE)
		ORDER BY Lotes.Caducidad ASC, Lotes.IdLote ASC;
	COMMIT TRANSACTION;
END

EXEC LotePorCaducidad @IdAlimento = 1


--Surtir solicitud completa por caducidad (FEFO) en una sola transaccion
CREATE PROCEDURE SurtirSolicitud
	@IdSolicitud INT
AS
BEGIN
	SET NOCOUNT ON;

	BEGIN TRY
		DECLARE @EstadoActual VARCHAR(20);
		SELECT @EstadoActual = Estado FROM Solicitudes WHERE IdSolicitud = @IdSolicitud;

		IF @EstadoActual IS NULL
			THROW 50010, 'La solicitud no existe', 1;

		IF @EstadoActual <> 'Pendiente'
			THROW 50011, 'Solo se pueden surtir solicitudes en estado Pendiente', 1;

		IF NOT EXISTS (SELECT 1 FROM DetalleSolicitudes WHERE IdSolicitud = @IdSolicitud)
			THROW 50012, 'La solicitud no tiene renglones', 1;

		BEGIN TRANSACTION;
			DECLARE @Hoy DATE = CAST(GETDATE() AS DATE);
			DECLARE @Ahora DATETIME2 = SYSDATETIME();
			DECLARE @IdDetalle INT, @IdAlimento INT, @Cantidad INT, @Restante INT;
			DECLARE @IdLote INT, @Existencia INT, @Tomar INT;

			DECLARE curDetalles CURSOR LOCAL FAST_FORWARD FOR
				SELECT IdDetalle, IdAlimento, Cantidad
				FROM DetalleSolicitudes
				WHERE IdSolicitud = @IdSolicitud
				ORDER BY IdDetalle;

			OPEN curDetalles;
			FETCH NEXT FROM curDetalles INTO @IdDetalle, @IdAlimento, @Cantidad;

			WHILE @@FETCH_STATUS = 0
			BEGIN
				SET @Restante = @Cantidad;

				DECLARE curLotes CURSOR LOCAL FAST_FORWARD FOR
					SELECT IdLote, Existencia
					FROM Lotes WITH (UPDLOCK, ROWLOCK)
					WHERE IdAlimento = @IdAlimento
						AND Existencia > 0
						AND Caducidad >= @Hoy
					ORDER BY Caducidad ASC, IdLote ASC;

				OPEN curLotes;
				FETCH NEXT FROM curLotes INTO @IdLote, @Existencia;

				WHILE @@FETCH_STATUS = 0 AND @Restante > 0
				BEGIN
					SET @Tomar = CASE WHEN @Restante <= @Existencia THEN @Restante ELSE @Existencia END;

					INSERT INTO SalidasLote (IdDetalle, IdLote, Cantidad, Fecha)
					VALUES (@IdDetalle, @IdLote, @Tomar, @Ahora);

					UPDATE Lotes
					SET Existencia = Existencia - @Tomar
					WHERE IdLote = @IdLote;

					SET @Restante = @Restante - @Tomar;
					FETCH NEXT FROM curLotes INTO @IdLote, @Existencia;
				END

				CLOSE curLotes;
				DEALLOCATE curLotes;

				IF @Restante > 0
				BEGIN
					CLOSE curDetalles;
					DEALLOCATE curDetalles;
					DECLARE @MsgFaltante NVARCHAR(200) = CONCAT('Producto insuficiente para el alimento ', @IdAlimento, ': faltan ', @Restante, ' unidades');
					THROW 50005, @MsgFaltante, 1;
				END

				FETCH NEXT FROM curDetalles INTO @IdDetalle, @IdAlimento, @Cantidad;
			END

			CLOSE curDetalles;
			DEALLOCATE curDetalles;

			UPDATE Solicitudes
			SET Estado = 'Confirmada'
			WHERE IdSolicitud = @IdSolicitud;
		COMMIT TRANSACTION;

		SELECT @IdSolicitud AS IdSolicitud, 'Confirmada' AS Estado;
	END TRY
	BEGIN CATCH
		IF CURSOR_STATUS('local', 'curLotes') >= -1
		BEGIN
			IF CURSOR_STATUS('local', 'curLotes') >= 0 CLOSE curLotes;
			DEALLOCATE curLotes;
		END
		IF CURSOR_STATUS('local', 'curDetalles') >= -1
		BEGIN
			IF CURSOR_STATUS('local', 'curDetalles') >= 0 CLOSE curDetalles;
			DEALLOCATE curDetalles;
		END
		IF @@TRANCOUNT > 0
			ROLLBACK TRANSACTION;

		INSERT INTO Errores (Procedimiento, NumeroError, Mensaje)
		VALUES ('SurtirSolicitud', ERROR_NUMBER(), ERROR_MESSAGE());

		THROW;
	END CATCH
END


--Consultar el origen de una salida
CREATE PROCEDURE ConsultarOrigenSalida
	@IdSalida INT
AS
BEGIN
	BEGIN TRANSACTION;
		SELECT SalidasLote.IdSalida, SalidasLote.Fecha AS FechaSalida, SalidasLote.Cantidad,
			Alimentos.Nombre AS Alimento, Alimentos.Unidad,
			Lotes.IdLote, Lotes.Recepcion, Lotes.Caducidad,
			Donantes.Nombre AS Donante, Donantes.Correo,
			Solicitudes.Folio, Organizaciones.Nombre AS Organizacion
		FROM SalidasLote
		INNER JOIN Lotes
		ON SalidasLote.IdLote = Lotes.IdLote
		INNER JOIN Donantes
		ON Lotes.IdDonante = Donantes.IdDonante
		INNER JOIN Alimentos
		ON Lotes.IdAlimento = Alimentos.IdAlimento
		INNER JOIN DetalleSolicitudes
		ON SalidasLote.IdDetalle = DetalleSolicitudes.IdDetalle
		INNER JOIN Solicitudes
		ON DetalleSolicitudes.IdSolicitud = Solicitudes.IdSolicitud
		INNER JOIN Organizaciones
		ON Solicitudes.IdOrganizacion = Organizaciones.IdOrganizacion
		WHERE SalidasLote.IdSalida = @IdSalida;
	COMMIT TRANSACTION;
END

EXEC ConsultarOrigenSalida @IdSalida = 1


--************************************************************
--INDICES Y COMPARACION DE PLANES DE EJECUCION
--************************************************************
CREATE NONCLUSTERED INDEX IX_Donantes_Correo
ON Donantes(Correo);

CREATE NONCLUSTERED INDEX IX_Lotes_Alimento_Caducidad
ON Lotes(IdAlimento, Caducidad, IdLote)
INCLUDE (Existencia);

--Consultas de prueba para comparar plan de ejecucion (activar Include Actual Execution Plan)
SET STATISTICS IO ON;
SET STATISTICS TIME ON;

SELECT IdDonante, Nombre, Correo
FROM Donantes
WHERE Correo = 'donativos@lacentral.com';

SELECT IdLote, Caducidad, Existencia
FROM Lotes
WHERE IdAlimento = 1 AND Existencia > 0 AND Caducidad >= CAST(GETDATE() AS DATE)
ORDER BY Caducidad ASC, IdLote ASC;

SET STATISTICS IO OFF;
SET STATISTICS TIME OFF;


--************************************************************
--PIVOT
--************************************************************
SELECT Zona,
       [1] AS Ene, [2] AS Feb, [3] AS Mar, [4] AS Abr, [5] AS May, [6] AS Jun,
       [7] AS Jul, [8] AS Ago, [9] AS Sep, [10] AS Oct, [11] AS Nov, [12] AS Dic
FROM (
    SELECT o.Zona, s.IdSolicitud, MONTH(s.Fecha) AS Mes
    FROM Organizaciones o
    LEFT JOIN Solicitudes s
        ON s.IdOrganizacion = o.IdOrganizacion
       AND s.Estado = 'Confirmada'
) AS Origen
PIVOT (COUNT(IdSolicitud) FOR Mes IN ([1],[2],[3],[4],[5],[6],[7],[8],[9],[10],[11],[12])) AS P;


--************************************
--Tecnicas avanzadas
--************************************

--Clasificar lotes por vigencia con CASE
SELECT Lotes.IdLote, Alimentos.Nombre, Lotes.Caducidad, Lotes.Existencia,
CASE
	WHEN Lotes.Caducidad < CAST(GETDATE() AS DATE) THEN 'Caducado'
	WHEN Lotes.Caducidad <= DATEADD(DAY, 7, CAST(GETDATE() AS DATE)) THEN 'Por caducar'
	ELSE 'Vigente'
END AS Vigencia
FROM Lotes
INNER JOIN Alimentos
ON Lotes.IdAlimento = Alimentos.IdAlimento
ORDER BY Lotes.Caducidad

--Union de salidas, lotes y donantes
SELECT SalidasLote.IdSalida, SalidasLote.Fecha, SalidasLote.Cantidad,
	Lotes.IdLote, Lotes.Caducidad,
	Alimentos.Nombre AS Alimento,
	Donantes.Nombre AS Donante
FROM SalidasLote
INNER JOIN Lotes
ON SalidasLote.IdLote = Lotes.IdLote
INNER JOIN Donantes
ON Lotes.IdDonante = Donantes.IdDonante
INNER JOIN Alimentos
ON Lotes.IdAlimento = Alimentos.IdAlimento
ORDER BY SalidasLote.IdSalida

--DENSE_RANK: ordenar organizaciones por solicitudes surtidas
--(las organizaciones con el mismo numero de solicitudes comparten posicion)
SELECT Organizaciones.Nombre, Organizaciones.Zona,
	COUNT(Solicitudes.IdSolicitud) AS SolicitudesSurtidas,
	DENSE_RANK() OVER (ORDER BY COUNT(Solicitudes.IdSolicitud) DESC) AS Posicion
FROM Organizaciones
LEFT JOIN Solicitudes
ON Organizaciones.IdOrganizacion = Solicitudes.IdOrganizacion AND Solicitudes.Estado = 'Confirmada'
GROUP BY Organizaciones.Nombre, Organizaciones.Zona

--********************
--CONSULTAS SIN CIFRADO
--********************

--Consultar datos cifrados de donantes (solo Administrador)
CREATE PROCEDURE ConsultarDonantesDescifrados
AS
BEGIN
	OPEN SYMMETRIC KEY ClaveBanco
	DECRYPTION BY CERTIFICATE CertificadoBanco

	SELECT IdDonante, Nombre, Correo,
	CONVERT(VARCHAR(20), DECRYPTBYKEY(IdentificadorFiscal)) AS IdentificadorFiscal
	FROM Donantes

	CLOSE SYMMETRIC KEY ClaveBanco
END


--Consultar datos cifrados de organizaciones (solo Administrador)
CREATE PROCEDURE ConsultarOrganizacionesDescifradas
AS
BEGIN
	OPEN SYMMETRIC KEY ClaveBanco
	DECRYPTION BY CERTIFICATE CertificadoBanco

	SELECT IdOrganizacion, Nombre, Zona,
	CONVERT(VARCHAR(30), DECRYPTBYKEY(Documento)) AS Documento
	FROM Organizaciones

	CLOSE SYMMETRIC KEY ClaveBanco
END

--Registrar donante con el identificador fiscal cifrado (Administrador)
CREATE PROCEDURE RegistrarDonante
	@Nombre NVARCHAR(100),
	@Correo VARCHAR(150),
	@IdentificadorFiscal VARCHAR(20)
AS
BEGIN
	DECLARE @Nuevo TABLE (IdDonante INT)

	OPEN SYMMETRIC KEY ClaveBanco
	DECRYPTION BY CERTIFICATE CertificadoBanco

	INSERT INTO Donantes(Nombre, Correo, IdentificadorFiscal)
	OUTPUT INSERTED.IdDonante INTO @Nuevo
	VALUES (@Nombre, @Correo, ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), @IdentificadorFiscal))

	CLOSE SYMMETRIC KEY ClaveBanco

	SELECT IdDonante FROM @Nuevo
END


--Registrar organizacion con el documento cifrado (Administrador)
CREATE PROCEDURE RegistrarOrganizacion
	@Nombre NVARCHAR(120),
	@Zona NVARCHAR(80),
	@Documento VARCHAR(30)
AS
BEGIN
	DECLARE @Nueva TABLE (IdOrganizacion INT)

	OPEN SYMMETRIC KEY ClaveBanco
	DECRYPTION BY CERTIFICATE CertificadoBanco

	INSERT INTO Organizaciones(Nombre, Zona, Documento)
	OUTPUT INSERTED.IdOrganizacion INTO @Nueva
	VALUES (@Nombre, @Zona, ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), @Documento))

	CLOSE SYMMETRIC KEY ClaveBanco

	SELECT IdOrganizacion FROM @Nueva
END


--*******************************
--FRAGMENTACION
--*******************************

--Horizontal
CREATE TABLE Lotes_2025 (
IdLote INT PRIMARY KEY,
IdDonante INT,
IdAlimento INT,
Recepcion DATE NOT NULL CHECK(Recepcion >= '2025-01-01' AND Recepcion <= '2025-12-31'),
Caducidad DATE,
Existencia INT
);

CREATE TABLE Lotes_2026 (
IdLote INT PRIMARY KEY,
IdDonante INT,
IdAlimento INT,
Recepcion DATE NOT NULL CHECK(Recepcion >= '2026-01-01' AND Recepcion <= '2026-12-31'),
Caducidad DATE,
Existencia INT
);

INSERT INTO Lotes_2025(IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia)
SELECT IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia
FROM Lotes
WHERE YEAR(Recepcion) = 2025

INSERT INTO Lotes_2026(IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia)
SELECT IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia
FROM Lotes
WHERE YEAR(Recepcion) = 2026

--Trigger para mantener sincronizada la fragmentacion horizontal (Lotes_2025 / Lotes_2026)
CREATE TRIGGER trg_sync_LotesFragmentacion
ON Lotes
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
	SET NOCOUNT ON;

	DELETE FROM Lotes_2025 WHERE IdLote IN (SELECT IdLote FROM deleted);
	DELETE FROM Lotes_2026 WHERE IdLote IN (SELECT IdLote FROM deleted);

	INSERT INTO Lotes_2025(IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia)
	SELECT IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia
	FROM inserted
	WHERE YEAR(Recepcion) = 2025;

	INSERT INTO Lotes_2026(IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia)
	SELECT IdLote, IdDonante, IdAlimento, Recepcion, Caducidad, Existencia
	FROM inserted
	WHERE YEAR(Recepcion) = 2026;
END

SELECT * FROM Lotes_2025
SELECT * FROM Lotes_2026

SELECT * FROM Lotes
SELECT * FROM LoteAgregado

UPDATE Donantes
SET Correo = 'donativos@lacentral.com'
WHERE IdDonante = 1

SELECT * FROM AlimentoAgregado
SELECT * FROM DonanteActualizado


--************************************************************
--CASO DE ACEPTACION (7 unidades = 4 del lote 1 + 3 del lote 2)
--************************************************************
--Ejemplo ejecutable: alimento con dos lotes vigentes (4 y 5 unidades)
--Al solicitar 7 unidades, SurtirSolicitud consume 4 del que caduca primero
--y 3 del segundo, dejando existencias en 0 y 2 respectivamente.
/*
INSERT INTO Alimentos(Nombre, Unidad) VALUES ('Avena prueba', 'kg');
DECLARE @IdAlimPrueba INT = SCOPE_IDENTITY();

EXEC RecibirLote @IdDonante = 1, @IdAlimento = @IdAlimPrueba, @Caducidad = '2027-01-15', @Existencia = 4;
EXEC RecibirLote @IdDonante = 2, @IdAlimento = @IdAlimPrueba, @Caducidad = '2027-02-20', @Existencia = 5;

EXEC RegistrarSolicitud @IdOrganizacion = 1, @IdAlimento = @IdAlimPrueba, @Cantidad = 7;
DECLARE @IdSolPrueba INT = (SELECT MAX(IdSolicitud) FROM Solicitudes);

EXEC SurtirSolicitud @IdSolicitud = @IdSolPrueba;

SELECT IdLote, Caducidad, Existencia FROM Lotes WHERE IdAlimento = @IdAlimPrueba ORDER BY Caducidad, IdLote;
SELECT IdSolicitud, Folio, Estado FROM Solicitudes WHERE IdSolicitud = @IdSolPrueba;
SELECT sl.IdSalida, sl.IdLote, sl.Cantidad, sl.Fecha
FROM SalidasLote sl
INNER JOIN DetalleSolicitudes ds ON ds.IdDetalle = sl.IdDetalle
WHERE ds.IdSolicitud = @IdSolPrueba;
*/
