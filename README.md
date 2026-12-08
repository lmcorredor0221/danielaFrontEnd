# Daniela Frontend

Interfaz web estática de Daniela. El backend se publica por separado en [DanielaBackend](https://github.com/lmcorredor0221/DanielaBackend). Los archivos de aplicación viven en la raíz del repositorio para que el backend pueda consumir este proyecto como submódulo en `mockup/`.

## Requisitos

- Node.js 22 o posterior.

## Instalar y compilar

```powershell
npm ci
npm run build
npm start
```

`npm start` abre exclusivamente una vista previa estática en `http://127.0.0.1:5173` (puerto configurable con `FRONTEND_PORT`). No inicia ni reenvía peticiones a la API; el inicio de sesión y las operaciones requieren el backend. La compilación crea `dist/` y excluye la semilla de demostración `js/data/seed.js` y los archivos de administración del repositorio.

Para usar Daniela completa, clona el backend con `git clone --recurse-submodules`, configura su entorno y ejecuta `npm run demo:local` desde ese repositorio, siguiendo su README. La interfaz y la API comparten `http://localhost:3000`; el puerto 5173 no reemplaza el puerto de la aplicación. `config.json` conserva `apiBase: ""` para enviar las peticiones al mismo origen y utilizar las cookies de autenticación.

Este repositorio es el submódulo `mockup/` del backend; su Dockerfile compila los recursos estáticos desde esa ruta. Para alojar los recursos estáticos en otro servidor, configura un proxy de `/api/*` hacia el backend conservando el mismo origen público y las cookies. No habilites CORS indiscriminadamente ni incrustes credenciales en `config.json`.

## Repositorio fuente y versiones

Edita y versiona el frontend en este repositorio. El backend fija un commit exacto de este proyecto en `mockup/` para compilar y ejecutar E2E integradas; publica primero el cambio de frontend y luego actualiza ese gitlink en `DanielaBackend`. No uses una copia anidada en el backend como segundo origen editable. Las instrucciones coordinadas están en el README del backend, sección “Canonical repositories and coordinated frontend releases”.

## Preparación para Azure

El flujo [Prepare Daniela frontend for Azure](.github/workflows/azure-frontend.yml) se ejecuta manualmente desde **Actions → Run workflow**, seleccionando `main`. Instala las dependencias del lockfile, compila y conserva durante siete días un artefacto con los archivos públicos del frontend. El resumen muestra el SHA completo que debe introducirse como `frontend_ref` al preparar el despliegue en [DanielaBackend](https://github.com/lmcorredor0221/DanielaBackend/actions).

La publicación de Daniela tiene un único responsable: el workflow del backend. Este incorpora el frontend desde `mockup/` y sirve interfaz, `/api/*` y cookies en el mismo origen. El frontend no necesita credenciales de Azure ni un token personal de GitHub. Sus cambios se coordinan con el backend mediante el SHA publicado en `main`; para conservar la versión como predeterminada, se actualiza después el gitlink del backend a ese mismo SHA.

Durante la configuración se pueden ejecutar workflows para comprobar la compilación, preparar artefactos y verificar la conexión OIDC del backend con Azure. Estas comprobaciones no publican Daniela. Este flujo solo tiene el evento `workflow_dispatch`: los push y pull requests no disparan despliegues.

El destino del piloto integrado es **Azure Container Apps Consumption**: grupo `rg-daniela-free`, entorno `cae-daniela-free` y aplicación `daniela-pilot`. La configuración inicial mantiene el almacenamiento de logs desactivado en el entorno (`none`), el ingreso de red deshabilitado, mínimo de cero y máximo de una réplica, y las revisiones inactivas. Estos ajustes preparan el recurso sin habilitar la aplicación pública. Al activar posteriormente una revisión deben revisarse las necesidades de base de datos, persistencia y tareas en segundo plano. El máximo de una réplica limita la concurrencia de instancias, no constituye un tope monetario. [Escalado](https://learn.microsoft.com/en-us/azure/container-apps/scale-app), [revisiones](https://learn.microsoft.com/en-us/azure/container-apps/revisions), [opciones de logs](https://learn.microsoft.com/en-us/azure/container-apps/log-options).

La suscripción de prueba ofrece crédito por tiempo limitado: los USD 200 iniciales vencen a los 30 días y no se renuevan mensualmente. Se debe conservar el límite de gasto activado y consultar el saldo y la vigencia reales en Azure. Un presupuesto emite alertas, pero no es un corte automático del servicio. Este flujo no crea servicios pagos ni cambia la oferta de la suscripción. [Cuenta gratuita](https://azure.microsoft.com/en-us/free/free-account-faq/), [límite de gasto](https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/spending-limit), [presupuestos](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets).

Las acciones oficiales están fijadas por SHA: [checkout](https://github.com/actions/checkout), [setup-node](https://github.com/actions/setup-node) y [upload-artifact](https://github.com/actions/upload-artifact). El artefacto usa una lista explícita de rutas públicas; no incluye la configuración de GitHub ni documentación del repositorio.
