# Diagrama de Base de Datos — Mejora SJR (Azure SQL)

**Motor de Base de Datos:** Microsoft Azure SQL Database (T-SQL)  
**Archivo fuente DDL:** `mejora-sjr-backend/schema.sql`  
**Total de entidades:** 8 tablas relacionales + 1 vista desnormalizada de lectura (`vw_IncidenciasDetalle`)

---

## 1. Diagrama Entidad-Relación (ERD)

```mermaid
erDiagram
    Roles ||--o{ Usuarios : "define perfil (IdRol)"
    Departamentos ||--o{ Categorias : "agrupa (IdDepartamento)"
    Departamentos ||--o{ Usuarios : "asigna personal (IdDepartamento)"
    Estados ||--o{ Incidencias : "controla ciclo de vida (IdEstado)"
    Categorias ||--o{ Incidencias : "clasifica (IdCategoria)"
    Usuarios ||--o{ Incidencias : "reporta como ciudadano (IdUsuario)"
    Usuarios ||--o{ Incidencias : "atiende como cuadrilla (IdTrabajadorAsignado)"
    Incidencias ||--o{ EvidenciasIncidencia : "adjunta fotos (IdIncidencia)"
    Usuarios ||--o{ EvidenciasIncidencia : "sube evidencia (IdUsuario)"
    Usuarios ||--o{ SolicitudesPassword : "solicita recuperacion (IdUsuario)"
    Usuarios ||--o{ SolicitudesPassword : "resuelve como superadmin (IdSuperadminResolutor)"

    Roles {
        INT IdRol PK
        VARCHAR_50 Nombre UK
    }

    Departamentos {
        INT IdDepartamento PK
        VARCHAR_100 Nombre UK
    }

    Estados {
        INT IdEstado PK
        VARCHAR_50 Nombre UK
    }

    Categorias {
        INT IdCategoria PK
        VARCHAR_100 Nombre
        INT IdDepartamento FK
        BIT Activo "DEFAULT 1 (Soft Delete)"
    }

    Usuarios {
        INT IdUsuario PK "IDENTITY(1,1)"
        VARCHAR_150 Nombre
        VARCHAR_150 Email UK
        VARCHAR_255 PasswordHash
        INT IdRol FK
        INT IdDepartamento FK "NULL para Rol 1 y 4"
        BIT Activo "DEFAULT 1 (Soft Delete)"
    }

    Incidencias {
        INT IdIncidencia PK "IDENTITY(1,1)"
        NVARCHAR_MAX Descripcion
        DECIMAL_10_8 Latitud
        DECIMAL_11_8 Longitud
        INT IdUsuario FK "Ciudadano"
        INT IdCategoria FK
        INT IdEstado FK "DEFAULT 1 (Recibido)"
        INT IdTrabajadorAsignado FK "NULL hasta despacho"
        DATETIME FechaCreacion "DEFAULT GETDATE()"
        DATETIME FechaActualizacion "DEFAULT GETDATE()"
    }

    EvidenciasIncidencia {
        INT IdEvidencia PK "IDENTITY(1,1)"
        INT IdIncidencia FK "ON DELETE CASCADE"
        INT IdUsuario FK
        VARCHAR_20 TipoEvidencia "INICIAL | RESOLUCION | PROCESO"
        VARCHAR_255 FotoUrl
        DATETIME FechaSubida "DEFAULT GETDATE()"
    }

    SolicitudesPassword {
        INT IdSolicitud PK "IDENTITY(1,1)"
        INT IdUsuario FK
        VARCHAR_150 Email
        VARCHAR_20 Estado "PENDIENTE | APROBADA | RECHAZADA"
        DATETIME FechaSolicitud "DEFAULT GETDATE()"
        DATETIME FechaResolucion "NULL"
        INT IdSuperadminResolutor FK "NULL"
        VARCHAR_255 NotasResolucion "NULL"
    }
```

---

## 2. Reglas de Integridad Protegidas a Nivel de Base de Datos

1. **Restricción jerárquica de departamentos (`CHK_Usuario_Depto`):**
   ```sql
   CONSTRAINT CHK_Usuario_Depto CHECK (
       (IdRol IN (2, 3) AND IdDepartamento IS NOT NULL) OR
       (IdRol IN (1, 4) AND IdDepartamento IS NULL)
   )
   ```
   Impide físicamente que un Trabajador (Rol 2) o Admin Departamental (Rol 3) quede sin dependencia, y que un Ciudadano (Rol 1) o Superadmin (Rol 4) quede atado a un departamento.
2. **Índice único filtrado de concurrencia (`UX_SolicitudesPassword_Usuario_Pendiente`):**
   ```sql
   CREATE UNIQUE INDEX UX_SolicitudesPassword_Usuario_Pendiente
       ON SolicitudesPassword (IdUsuario)
       WHERE Estado = 'PENDIENTE';
   ```
   Permite conservar el historial completo de solicitudes aprobadas/rechazadas, pero garantiza atómicamente que un usuario solo pueda tener **una solicitud `PENDIENTE`** a la vez.
3. **Borrado lógico (Soft Delete):**
   Tanto `Usuarios.Activo` como `Categorias.Activo` usan `BIT NOT NULL DEFAULT 1` para preservar la integridad referencial e histórica de incidencias pasadas.
4. **Vista de Lectura Ligera (`vw_IncidenciasDetalle`):**
   Desnormaliza `Incidencias` con `Estados`, `Categorias`, `Departamentos`, `Usuarios` (ciudadano y trabajador) y la evidencia fotográfica más relevante (`FotoInicialUrl`, `FotoResolucionUrl`) para acelerar las consultas de bandeja móvil y dashboard web.

---

## 3. Código DBML (Opcional para exportar imagen PNG/PDF gratis en dbdiagram.io)

Si deseas una imagen en alta resolución para tu presentación o PDF, copia y pega este bloque en [https://dbdiagram.io/d](https://dbdiagram.io/d) y pulsa **Export → PNG / PDF**:

```dbml
Table Roles {
  IdRol int [pk]
  Nombre varchar(50) [not null, unique]
}

Table Departamentos {
  IdDepartamento int [pk]
  Nombre varchar(100) [not null, unique]
}

Table Estados {
  IdEstado int [pk]
  Nombre varchar(50) [not null, unique]
}

Table Categorias {
  IdCategoria int [pk]
  Nombre varchar(100) [not null]
  IdDepartamento int [not null, ref: > Departamentos.IdDepartamento]
  Activo bit [not null, default: 1]
}

Table Usuarios {
  IdUsuario int [pk, increment]
  Nombre varchar(150) [not null]
  Email varchar(150) [not null, unique]
  PasswordHash varchar(255) [not null]
  IdRol int [not null, ref: > Roles.IdRol]
  IdDepartamento int [null, ref: > Departamentos.IdDepartamento]
  Activo bit [not null, default: 1]
}

Table Incidencias {
  IdIncidencia int [pk, increment]
  Descripcion nvarchar [not null]
  Latitud decimal(10,8) [not null]
  Longitud decimal(11,8) [not null]
  IdUsuario int [not null, ref: > Usuarios.IdUsuario]
  IdCategoria int [not null, ref: > Categorias.IdCategoria]
  IdEstado int [not null, default: 1, ref: > Estados.IdEstado]
  IdTrabajadorAsignado int [null, ref: > Usuarios.IdUsuario]
  FechaCreacion datetime [not null]
  FechaActualizacion datetime [not null]
}

Table EvidenciasIncidencia {
  IdEvidencia int [pk, increment]
  IdIncidencia int [not null, ref: > Incidencias.IdIncidencia]
  IdUsuario int [not null, ref: > Usuarios.IdUsuario]
  TipoEvidencia varchar(20) [not null]
  FotoUrl varchar(255) [not null]
  FechaSubida datetime [not null]
}

Table SolicitudesPassword {
  IdSolicitud int [pk, increment]
  IdUsuario int [not null, ref: > Usuarios.IdUsuario]
  Email varchar(150) [not null]
  Estado varchar(20) [not null, default: 'PENDIENTE']
  FechaSolicitud datetime [not null]
  FechaResolucion datetime [null]
  IdSuperadminResolutor int [null, ref: > Usuarios.IdUsuario]
  NotasResolucion varchar(255) [null]
}
```
