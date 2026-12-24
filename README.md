# @NDTCPF: puesta en marcha

App web de tareas con usuarios, evidencias y trazabilidad. Usa Firebase (Google) para usuarios y base de datos.

## 1. Crear la base de datos en Google (unos 10 minutos)

1. Entra a https://console.firebase.google.com y crea un proyecto llamado `cuadrilla`. No uses el proyecto de los checklists: las reglas de seguridad son distintas y se reemplazarían.
2. **Authentication** > Comenzar > Correo electrónico/contraseña > Habilitar.
3. **Realtime Database** > Crear base de datos > modo bloqueado.
4. En la pestaña **Reglas** de la base, borra todo, pega el contenido de `database.rules.json` y pulsa **Publicar**. Sin este paso la app no puede leer ni guardar.
5. **Configuración del proyecto** (engranaje) > Tus apps > ícono web `</>` > registra la app. Copia los valores de `firebaseConfig` en `docs/firebase-config.js`. Revisa que `databaseURL` venga incluido; si falta, cópialo desde Realtime Database.

Esos valores identifican el proyecto y quedan visibles en la página. No son una contraseña: la protección la dan las reglas del paso 4.

## 2. Publicar

**Opción A, GitHub Pages:** crea un repositorio público `cuadrilla`, sube los archivos que están **dentro** de `docs`, y activa Settings > Pages > Deploy from a branch > `main` / `(root)`. Quedará en `https://TU-USUARIO.github.io/cuadrilla/`.

**Opción B, Firebase Hosting** (requiere Node.js instalado), desde esta carpeta:

    npx firebase-tools login
    npx firebase-tools deploy --project ID-DE-TU-PROYECTO

Este comando publica la página y también las reglas.

## 3. Primer ingreso

**Entra tú primero, apenas publiques.** La primera cuenta que se crea queda como administradora. Las siguientes esperan tu aprobación en Usuarios.

Después: crea un tablero, agrega a las personas y asigna tareas. En el celular, abre el enlace y elige "Agregar a pantalla de inicio".

## Perfiles

| Perfil | Puede |
|---|---|
| Administrador | Ver todos los tableros y manejar usuarios |
| Supervisor | Crear tableros; asignar, aprobar y eliminar tareas en los suyos |
| Miembro | Crear tareas, avanzar las propias y subir evidencias |
| Solo lectura | Mirar sus tableros |

## Evidencias

Las fotos se reducen a 1600 píxeles antes de subir. Otros archivos: máximo 7 MB. Todo se guarda en la misma base de datos, por lo que no hace falta contratar almacenamiento aparte.

## Avisos por correo

`correo/Codigo.gs` es un proyecto de Google Apps Script. Se pega en https://script.google.com, se ejecuta `autorizar` una vez y se publica como aplicación web (Ejecutar como: yo; Acceso: cualquier usuario). La dirección que entrega va en `mail`, dentro de `docs/firebase-config.js`. Una cuenta de Gmail permite 100 destinatarios al día.

## Modificar la app

El código está en `src`. Con Node.js: `npm install`, `npm run build` (genera `docs/index.html`) y `npm test` (prueba los permisos).
