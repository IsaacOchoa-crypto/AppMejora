# Documentación Técnica: Arquitectura, Patrones de Diseño y SOLID — Mejora SJR

Este documento describe la arquitectura de software, los patrones de diseño implementados y la aplicación de los principios **SOLID** en la plataforma **Mejora SJR** (San Juan del Río), con ejemplos reales extraídos del código fuente.

---

## 1. Arquitectura General del Sistema

La plataforma está construida como una solución desacoplada en **3 aplicaciones** sobre una base de datos central en **Azure SQL**:

```mermaid
flowchart LR
    subgraph Frontend [Capa de Presentación - Patrón MVVM]
        WEB["Web Admin (Next.js)<br/>Roles 3 y 4"]
        MOB["App Móvil (React Native / Expo)<br/>Roles 1 y 2"]
    end

    subgraph Backend [Backend API - Arquitectura de N-Capas]
        MW["Middlewares<br/>JWT + RBAC + ErrorHandler"]
        RT["Routes<br/>IoC / Inyección de Dependencias"]
        CT["Skinny Controllers<br/>Capa HTTP"]
        SV["Services<br/>Lógica de Negocio (ISP)"]
        RP["Repositories<br/>Acceso a Datos (Sql / Mock)"]
    end

    DB[("Azure SQL Database")]

    WEB & MOB -->|"HTTPS + Bearer JWT"| MW --> RT --> CT --> SV --> RP --> DB
```

### A. Backend (`mejora-sjr-backend`): Arquitectura de N-Capas Clásica
1. **Capa de Rutas y Middlewares (`src/routes/`, `src/middlewares/`):** Ensambla dependencias (Inversión de Control) y aplica seguridad JWT + RBAC antes de llegar al controlador.
2. **Capa de Controladores (`src/controllers/`):** *Skinny Controllers*. Su única responsabilidad es leer `req.body` / `req.params` / `req.user`, invocar al servicio correspondiente y devolver el código HTTP JSON. Nunca acceden a SQL ni contienen reglas de negocio.
3. **Capa de Servicios (`src/services/` y `src/services/contracts/`):** Contiene la lógica de negocio pura, validaciones de dominio y reglas de aislamiento departamental.
4. **Capa de Repositorios (`src/repositories/`):** Única capa autorizada para ejecutar consultas T-SQL parametrizadas contra Azure SQL (`Sql*Repository`) o en memoria para pruebas (`Mock*Repository`).

### B. Frontend Web (`mejora-sjr-admin`) y Móvil (`mejora-sjr-mobile`): Patrón MVVM
1. **Model (`src/models/`):** Interfaces y tipos de dominio TypeScript (`CategoriaReporte`, `TareaBandeja`, `UsuarioSession`).
2. **View (`src/views/`, `src/components/`):** Componentes `.tsx` puramente presentacionales ("tontos"). No ejecutan `fetch` ni validan reglas de negocio; solo pintan el estado y disparan eventos del ViewModel.
3. **ViewModel (`src/viewModels/`):** Custom hooks de React (`useCatalogosViewModel`, `useBandejaViewModel`, `useMisDatosViewModel`) que encapsulan el estado (`isLoading`, `error`, listas filtradas) y consumen contratos de servicios inyectados.
4. **Services & Composition Root (`src/services/`, `src/providers/`, `src/app/*/page.tsx`):** Los contratos en `src/services/contracts/` desacoplan los ViewModels de las implementaciones HTTP (`src/services/api/`) y Mocks (`src/services/mocks/`).

---

## 2. Patrones de Diseño Implementados (con Ejemplos Reales)

### 2.1 Patrón Repository (Backend)
Abstrae el acceso a Azure SQL detrás de un contrato común (`ICatalogoRepository`, `IIncidenciaRepository`, `IUsuarioRepository`).

**Ejemplo real (`mejora-sjr-backend/src/repositories/SqlCatalogoRepository.js`):**
```javascript
class SqlCatalogoRepository extends ICatalogoRepository {
  constructor(pool) {
    super();
    this.pool = pool;
  }

  async cambiarEstadoCategoria(idCategoria, activo) {
    const request = this.pool.request();
    request.input('IdCategoria', sql.Int, Number(idCategoria));
    request.input('Activo', sql.Bit, activo ? 1 : 0);
    // Consulta parametrizada segura contra SQL Injection
    await request.query(`UPDATE Categorias SET Activo = @Activo WHERE IdCategoria = @IdCategoria;`);
  }
}
```

### 2.2 Inyección de Dependencias / Inversión de Control (Backend y Frontend)
Ningún controlador ni ViewModel instancia sus propias dependencias concretas; las recibe ensambladas desde afuera.

**Ejemplo real Backend (`mejora-sjr-backend/src/routes/incidenciaRoutes.js`):**
```javascript
const createIncidenciaRouter = (incidenciaRepository, catalogoRepository, usuarioRepository, jwtSecret) => {
  const router = express.Router();

  const consultaService = new IncidenciaConsultaService(incidenciaRepository);
  const creacionService = new IncidenciaCreacionService(incidenciaRepository, catalogoRepository);
  const operacionService = new IncidenciaOperacionService(incidenciaRepository, usuarioRepository);

  const incidenciaController = new IncidenciaController({
    consultaService,
    creacionService,
    operacionService
  });
  // ...
};
```

**Ejemplo real Móvil (`mejora-sjr-mobile/src/providers/BandejaProvider.tsx`):**
```tsx
export function BandejaProvider({ consultaService, perfilService }: BandejaProviderProps) {
  const { authService, storageService, session, actualizarSesionUsuario, cerrarSesion } = useAuth();
  const consulta = useMemo(
    () => consultaService ?? new BandejaConsultaApiService(authService),
    [consultaService, authService]
  );
  const perfil = useMemo(
    () => perfilService ?? new PerfilApiService(authService, undefined, storageService),
    [perfilService, authService, storageService]
  );
  const viewModel = useBandejaViewModel(consulta);
  // ...
}
```

### 2.3 Patrón MVVM (Frontend Web y Móvil)
La Vista solo renderiza lo que el ViewModel expone.

**Ejemplo real (`mejora-sjr-admin/src/views/auth/SolicitarRecuperacionModal.tsx`):**
```tsx
const { email, setEmail, cargando, mensajeExito, error, enviarSolicitud, limpiarEstado } =
  useSolicitarRecuperacionViewModel(service, emailInicial, isOpen);
```
La vista no contiene `fetch()`, ni URLs de endpoints, ni lógica de red; todo vive en `SolicitudRecuperacionApiService` inyectado al ViewModel.

### 2.4 Patrón Facade + CQRS Ligero (Backend)
* **CQRS Ligero:** Las lecturas de incidencias (`IncidenciaConsultaService`) consultan la vista desnormalizada `vw_IncidenciasDetalle`, separándose físicamente de las escrituras (`IncidenciaCreacionService` e `IncidenciaOperacionService`).
* **Facade:** `IncidenciaService.js` actúa como fachada ligera de compatibilidad delegando a los 3 servicios segregados.

### 2.5 Chain of Responsibility (Middlewares de Seguridad Express)
Cada petición HTTP atraviesa una cadena ordenada de filtros (`authenticateToken` → `authorizeRoles` → `Controller` → `errorHandler`).

---

## 3. Aplicación de los Principios SOLID

| Principio | Implementación concreta en Mejora SJR |
| :--- | :--- |
| **S — Single Responsibility (SRP)** | `IncidenciaController.js` solo traduce HTTP (`req`/`res`). `CatalogoService.js` solo aplica reglas de catálogos y RBAC. `MisDatosView.tsx` solo dibuja la interfaz móvil. |
| **O — Open/Closed (OCP)** | Para agregar un nuevo origen de datos (ej. PostgreSQL o Mock) basta crear una clase que extienda `IIncidenciaRepository` sin modificar ningún servicio ni controlador. |
| **L — Liskov Substitution (LSP)** | En pruebas unitarias (242 tests en Jest y suites en Móvil), `Mock*Repository` y `Mock*Service` sustituyen a `Sql*Repository` y `*ApiService` sin alterar el comportamiento de la aplicación. |
| **I — Interface Segregation (ISP)** | En Backend, las operaciones de incidencias se dividieron en 3 contratos (`IIncidenciaConsultaService`, `IIncidenciaCreacionService`, `IIncidenciaOperacionService`). En Frontend, los contratos están segregados por caso de uso (`IReporteSubmissionService`, `IReporteConsultaService`, `ISolicitudRecuperacionService`). |
| **D — Dependency Inversion (DIP)** | Los ViewModels (`useDashboardViewModel`, `useIntercepcionViewModel`, `useCatalogosViewModel`) y los servicios de backend dependen de interfaces/contratos abstractos, nunca de clases concretas de red o SQL. |

---

## 4. Seguridad "Cero Confianza" y Matriz RBAC

Todo endpoint protegido valida el **JWT** en backend e ignora parámetros manipulados desde el cliente:

| Rol | ID | Plataforma | Alcance y Restricciones |
| :--- | :---: | :--- | :--- |
| **Ciudadano** | `1` | App Móvil | Solo ve categorías activas (`Activo = 1`), crea reportes y consulta únicamente sus propios reportes (`GET /api/incidencias/mis-reportes`). |
| **Trabajador de Campo** | `2` | App Móvil | Solo consulta órdenes asignadas a su `idUsuario`, actualiza estado (`2 → 3 → 4`) y cambia su contraseña desde **Mis datos**. |
| **Admin de Departamento** | `3` | Web Admin | Aislamiento estricto por `idDepartamento` (JAPAM `#1` o Servicios Públicos `#2`). Gestiona incidencias y catálogos solo de su dependencia. |
| **Superadmin** | `4` | Web Admin | Visión global municipal, alta/edición/desactivación de empleados (Roles 2 y 3) y aprobación de solicitudes de recuperación de contraseña. |
