# 4. Roles y permisos

| Rol | Permisos |
|---|---|
| Administrador | Gestiona catálogos, registra cuentas de personal interno (`Administrador`/`Almacenista`) y accede a campos cifrados. |
| Almacenista | Recibe lotes y confirma salidas (surtido FEFO). |
| Representante | Captura solicitudes multi-renglón y consulta el historial de su organización. |
| Donante | Registra lotes donados y consulta el destino de sus alimentos en el portal del donante. |

En la aplicación Node.js los roles se validan en el middleware (`src/middleware/auth.js`) y en cada ruta con `requireRole(...)`. Un Representante solo puede registrar solicitudes para su propia organización y un Donante solo opera sobre sus propios lotes.

No existe registro ni inicio de sesión de usuarios genéricos: las cuentas de **personal interno** solo las crea un `Administrador` (`POST /api/auth/register`), mientras que **Donantes** (`POST /api/donantes/registro`) y **Organizaciones** (`POST /api/organizaciones/registro`) se registran desde sus flujos específicos.