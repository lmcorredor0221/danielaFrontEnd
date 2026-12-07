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
