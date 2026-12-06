# 8. Ejecución e instalación

## Base de datos

1. Abrir SQL Server Management Studio (o sqlcmd) conectado a la instancia (ej. `localhost\SQLEXPRESS`).
2. Ejecutar `Banco alimentos SQL.sql`.
3. Verificar tablas, procedimientos y datos de prueba.

## Aplicación Node.js

1. Instalar dependencias: `npm install`.
2. Copiar `.env.example` a `.env` y ajustar (servidor, puerto, credenciales).
3. Iniciar: `npm start` (o `node src/server.js`).
4. Abrir `http://localhost:3000`.

## Usuarios de demostración

| Usuario | Contraseña | Rol |
|---|---|---|
| admin | admin123 | Administrador |
| almacen | almacen123 | Almacenista |
| rep1 | rep123 | Representante (org 1) |

## Scripts npm

Definir en `package.json`: `"start": "node src/server.js"`.