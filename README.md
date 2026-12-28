# Camila Leiva | Psicología online

Sitio de atención psicológica exclusivamente telemática, con agenda y reservas conectables a Google Calendar. Node.js **22.9 o superior**, sin dependencias externas.

La portada presenta el texto centrado y seis objetos abstractos animados. En escritorio responden suavemente al cursor. El control «Pausar movimiento» detiene la animación; se respeta la preferencia de movimiento reducido del sistema y se pausan los objetos fuera de pantalla.

## Identidad visual

La marca visible es **Terapia frecuencia amorosa · Ps. Camila Belén Leiva S.**, basada en el logo proporcionado. El emblema modernizado conserva el perfil, el ojo y una flor. Está en `public/brand-emblem.png`, con fondo transparente, y se usa en cabecera, pie e icono del navegador. `public/brand-logo.svg` contiene la versión horizontal autónoma con el nombre completo y el emblema integrado. Los recursos se sirven desde `/brand-emblem.png` y `/brand-logo.svg` y viajan con el repositorio al desplegar en Render.

## Primera configuración o .env vacío

```sh
git pull origin main
npm.cmd run setup
npm.cmd run dev
```

`setup` crea `.env` a partir de la plantilla si falta o está vacío. Pregunta únicamente por el ID y el secreto OAuth que falten (el secreto se introduce sin mostrarse), y después pregunta duración, precio, días y horarios. Conserva las credenciales existentes y el token si siguen correspondiendo a la cuenta y al cliente configurados. Si cambias el cliente o la cuenta, deja el token vacío para pedir una autorización nueva. Introduce los datos de Google en tu terminal local, nunca en el chat.

No hay un `.env` de pruebas con credenciales reales. `.env.example` es solo una plantilla; `npm test` usa respuestas simuladas de Google sin conectar con una cuenta ni enviar invitaciones. El `.env` privado no se descarga con Git. Para sustituir credenciales ya guardadas, usa `npm.cmd run setup:env -- --replace-google`.

## Importar el archivo de Google sin pegar JSON

```sh
npm.cmd run setup:google
npm.cmd run dev
```

En Windows se abre un selector: elige el archivo `.json` descargado de Google Cloud. En otros sistemas se solicita su ruta. No pegues JSON en PowerShell ni en CMD. El asistente lee el archivo, valida la URI de retorno y guarda ID y secreto únicamente en `.env`. Después pregunta los datos de atención.

Para indicar directamente un archivo y conservar los datos de sesiones:

```sh
npm.cmd run setup:env -- --json-file "C:\Users\Paula\Downloads\client_secret.json"
```

Usa el nombre real de tu archivo. Si cancelas la selección o el archivo no es válido, no se modifica `.env`. El modo anterior de pegado oculto sigue disponible con `npm.cmd run setup:env -- --json`.

Usa credenciales activas del mismo cliente. Si compartiste el secreto en un chat o repositorio, reemplázalo en Google Cloud y utiliza el nuevo únicamente en tu computador.

## Abrir en Visual Studio Code

Si ya clonaste el repositorio, abre una terminal en su carpeta y ejecuta:

```sh
git pull origin main
npm start
```

El terminal mostrará una dirección como `http://localhost:3000`. Haz Ctrl+clic en ella o cópiala al navegador. El proceso debe permanecer abierto. Detener con Ctrl+C. No uses Live Server ni abras `index.html` directamente: las reservas necesitan el servidor Node.

Para una primera instalación:

```sh
git clone https://github.com/PaulaNarvaez/agendamiento_web.git
cd agendamiento_web
code .
npm start
```

`npm run dev` abre la autorización de Google si falta el token (con el ID y el secreto ya configurados), espera a que termine y luego inicia el servidor con recarga al editar. Si faltan credenciales o datos de atención, se detiene indicando los nombres de las variables pendientes. La apertura automática requiere un navegador local; si falla, abre el enlace impreso en ese mismo computador. `.env` se carga automáticamente al iniciar; al cambiar sus valores reinicia el servidor. Si el puerto está ocupado, define otro `PORT` en `.env`, por ejemplo `PORT=3001`. El terminal imprimirá el puerto utilizado.

## Actualizar desde la versión con enlace fijo

Ejecuta `git pull origin main`, conserva tu `.env` y reinicia con `npm.cmd start` en Windows. No necesitas crear un enlace Meet ni volver a autorizar si ya concediste los permisos de Calendar. Comprueba `npm.cmd run check:config`: deben estar completos duración, valor, días y horas, además de las credenciales. Prueba dos reservas con datos propios y verifica que sus eventos e invitaciones contengan enlaces Meet diferentes. Las pruebas automatizadas usan Google simulado; la comprobación con la cuenta real sigue siendo necesaria.

## Publicar sin dejar tu computador encendido: Render

El repositorio incluye `render.yaml`, Node 24 y un lockfile para instalar con `npm ci`. La configuración solicita un servicio web con plan **Free**. Comprueba disponibilidad y condiciones del plan en Render antes de crearlo; no se ha realizado un despliegue desde este entorno ni se verificaron sus condiciones comerciales actuales. La URL pública la asigna Render al crear el servicio.

1. Sube la foto y cualquier cambio pendiente a GitHub.
2. En [Render](https://render.com/), entra con GitHub usando **PaulaNarvaez**.
3. Elige **New → Blueprint**, conecta `PaulaNarvaez/agendamiento_web` y selecciona `main`.
4. Revisa que el servicio indique **Free**. Completa los valores privados que solicita el Blueprint: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `SESSION_DURATION_MINUTES`, `SESSION_PRICE_CLP`, `AVAILABLE_WEEKDAYS` y `AVAILABLE_HOURS`. Usa los valores activos de tu `.env` local, sin publicarlos en GitHub. La cuenta y calendario ya se fijan a `t.frecuenciaamorosa@gmail.com`.
5. Despliega y espera a que Render marque el servicio como activo. Abre la dirección HTTPS `.onrender.com` que muestre su panel. Usa esa dirección para compartir la web.
6. Haz una reserva con datos propios y comprueba Calendar, Meet e invitación. El endpoint `/health` comprueba el proceso web, no el envío de correos ni la autorización de Google.

Tu computador puede apagarse: el servidor está en Render. Los planes gratuitos pueden suspender servicios por inactividad y tener arranques lentos, cuotas y limitaciones. Es una opción para comenzar y mostrar el proyecto, sin garantía de disponibilidad continua. Para atención de pacientes con requisitos de disponibilidad, evalúa un plan con servicio permanente.

La autorización de Google se completa primero en tu computador; en Render se ejecuta `npm start`, no el asistente interactivo. El callback local de Google no necesita convertirse en la URL pública porque la web no inicia sesiones OAuth de pacientes. Una app OAuth en modo prueba puede requerir renovar su autorización a los siete días. No publiques un secreto expuesto: reemplázalo y usa credenciales activas.

El Blueprint configura `TRUST_PROXY_HOPS=1` para identificar visitantes detrás del proxy y evitar compartir el mismo límite de reservas entre todos. No actives esa opción en otros entornos sin revisar su cadena de proxies. Se usa una sola instancia. Las reservas permanecen en Google Calendar; la foto se recupera desde GitHub en cada despliegue.

## Incorporar la foto de Camila

Guarda la fotografía original como JPG, PNG o WebP en tu computador. En Windows ejecuta:

```powershell
npm.cmd run setup:photo
```

Selecciona la imagen en la ventana. Se copia sin modificar sus bytes a `public/camila.jpg`, `public/camila.png` o `public/camila.webp`, según su formato real; la web aplica el difuminado mediante CSS. Si había una imagen distinta, se conserva un respaldo en `.local-backups`, excluido de Git. Después súbela:

```powershell
git add "public/camila.*"
git commit -m (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
git push origin main
```

Conserva la foto en el repositorio para que aparezca también en Render. La vista previa de la imagen dentro del chat no es un archivo disponible para el despliegue.

## Estado de las reservas

Sin la configuración completa, la agenda muestra **«Agenda no disponible»** y bloquea la selección de horarios y el formulario. No ofrece horas de ejemplo ni un botón de reserva ficticia. Las API de disponibilidad y reserva responden con 503 hasta completar la configuración. No basta con indicar una dirección de correo: su titular debe autorizar el acceso a Google.

Cuenta organizadora prevista: **t.frecuenciaamorosa@gmail.com**. El correo no es una credencial y no otorga acceso al calendario. La autorización debe realizarla la titular de esta cuenta; cambiar el código o el correo en la configuración no concede acceso a Google.

## Completar duración, precio, días y horas sin editar archivos

Ejecuta `npm.cmd run setup:sessions` en Windows (o `npm run setup:sessions`). El asistente pregunta los cuatro datos reales de atención y los guarda en tu `.env` local, conservando las credenciales de Google. Los valores de ejemplo de las preguntas no se guardan automáticamente. Si ya existe un valor, Enter permite conservarlo. Las horas se interpretan en Chile y no pueden superponerse según la duración indicada. Al terminar, inicia con `npm.cmd run dev`.

`git pull` actualiza el código y la plantilla pública; no completa tu `.env` privado.

## Si la agenda no está habilitada

En la terminal de VS Code, dentro de la carpeta del proyecto, ejecuta `npm.cmd run check:config` (Windows) o `npm run check:config` (otros sistemas). El informe muestra la ruta del `.env` esperado y únicamente los nombres de las variables vacías, nunca sus valores. Completa esos campos en tu computador, guarda el archivo, detén el servidor con Ctrl+C y vuelve a ejecutar `npm.cmd start`. No sobrescribas tu `.env` con la plantilla: perderías tu autorización de Google.

La autorización de Google y la configuración de la sesión son requisitos separados. Tener un refresh token no habilita reservas si falta duración, precio, días u horas. El informe verifica presencia; no garantiza que Google acepte las credenciales. Al iniciar sin la configuración completa, el servidor también imprime automáticamente los campos que faltan. Si ves «Probar reserva de demostración», estás ejecutando una versión anterior: actualiza el código, reinicia el proceso y recarga el navegador.

## Cambiar las invitaciones a t.frecuenciaamorosa@gmail.com

Detén el servidor antes de cambiar de cuenta. En Google Auth Platform → Público, agrega `t.frecuenciaamorosa@gmail.com` como usuario de prueba si la app continúa en modo prueba. Después ejecuta:

```sh
git pull origin main
npm.cmd run connect:google -- --account=t.frecuenciaamorosa@gmail.com
npm.cmd run dev
```

En el navegador autoriza **t.frecuenciaamorosa@gmail.com**. La cuenta permitida es exclusivamente `t.frecuenciaamorosa@gmail.com`, incluso si tu `.env` conserva otra. `npm.cmd run dev` inicia una nueva autorización cuando detecta la cuenta o el calendario anteriores. El parámetro `--account` se admite para esa misma dirección y rechaza otras. Solo después de verificar la nueva cuenta, el asistente actualiza `GOOGLE_ACCOUNT_EMAIL`, `GOOGLE_CALENDAR_ID` y `GOOGLE_REFRESH_TOKEN` en `.env`. Conserva ID, secreto, duración, precio y horarios. No reemplaces tu `.env` por la plantilla.

Las nuevas reservas se crean en el calendario principal de la nueva cuenta, que será la organizadora de las invitaciones. Google controla la dirección técnica que entrega sus notificaciones; no es un correo SMTP personalizado. Los eventos existentes de la cuenta anterior no se migran ni se eliminan, y sus bloqueos no se consultan en el calendario nuevo: refleja allí las sesiones vigentes antes de aceptar nuevas reservas.

### Aplicar el cambio también en Render

Después de autorizar la nueva cuenta localmente, ejecuta `npm.cmd run check:google`. En Render → servicio → Environment, actualiza **juntos** `GOOGLE_ACCOUNT_EMAIL` y `GOOGLE_CALENDAR_ID` a `t.frecuenciaamorosa@gmail.com`, y `GOOGLE_REFRESH_TOKEN` al nuevo valor generado en tu `.env` local. Conserva ID y secreto si usaste el mismo cliente OAuth; si cambiaste de cliente, actualiza ambos también. No compartas esos valores en el chat ni los subas a GitHub. Guarda y vuelve a desplegar. Cambiar `render.yaml` no sustituye la autorización ni garantiza la actualización de un servicio creado manualmente.

Hasta que la configuración y el token correspondan a la cuenta nueva, las reservas quedarán deshabilitadas o Google rechazará la consulta. Google puede enviar las invitaciones mediante sus propias direcciones técnicas, mostrando la cuenta nueva como organizadora. Los pacientes pueden aceptar la invitación de Calendar.

## Conectar tu cuenta de Google (en tu propio computador)

1. En [Google Cloud Console](https://console.cloud.google.com/), crea o selecciona un proyecto y habilita **Google Calendar API**.
2. Configura la pantalla de consentimiento OAuth en Google Auth Platform. Para una cuenta Gmail personal el público es externo. Mientras la aplicación esté en modo prueba, agrega `t.frecuenciaamorosa@gmail.com` como usuario de prueba. Solicita los permisos `openid`, `email`, `https://www.googleapis.com/auth/calendar.events` y `https://www.googleapis.com/auth/calendar.freebusy`.
3. Crea un cliente OAuth de tipo **Aplicación de escritorio**. El ID de cliente proporcionado ya está incluido en `.env.example`. Copia el secreto completo al archivo `.env` local, usando `.env.example` como modelo. Si ya tienes un `.env`, actualiza solo `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` sin sobrescribir tus otros valores. Puedes crear la copia desde el explorador de VS Code. No subas `.env` a Git ni compartas contraseñas o tokens.
4. Conserva `GOOGLE_ACCOUNT_EMAIL=t.frecuenciaamorosa@gmail.com` y `GOOGLE_CALENDAR_ID=t.frecuenciaamorosa@gmail.com` para usar tu calendario principal. Después ejecuta:

   ```sh
   npm run connect:google
   ```

5. Abre el enlace de Google que imprime el terminal **en el mismo computador**. Inicia sesión en la cuenta indicada y concede los permisos. El asistente comprueba la cuenta autorizada y guarda el refresh token en `.env` sin mostrarlo. Usa un retorno local en el puerto 53682 y expira a los diez minutos. Este asistente es para desarrollo local, no es una ruta pública del sitio.
6. Define en `.env` la duración, valor, días y horas. No se incluyen valores clínicos ni comerciales inventados:

   | Variable | Contenido |
   | --- | --- |
   | `SESSION_DURATION_MINUTES` | Duración de la sesión en minutos, de 15 a 180 |
   | `SESSION_PRICE_CLP` | Valor en pesos chilenos, sin separadores |
   | `AVAILABLE_WEEKDAYS` | Días separados por coma: 0 domingo, 1 lunes … 6 sábado |
   | `AVAILABLE_HOURS` | Horas de inicio `HH:MM`, separadas por coma, horario de Chile |

7. Reinicia `npm start`. La página debe mostrar que la agenda está habilitada. Comprueba con datos propios una reserva: evento en tu calendario, invitación recibida por el paciente, fecha/hora/profesional/enlace correctos y bloqueo del mismo horario. Esta prueba requiere autorización real y aún está pendiente.

En modo prueba de Google, los refresh tokens de apps externas pueden caducar a los siete días. Antes de abrir reservas públicas, completa los requisitos de publicación/verificación de Google. No uses una autorización temporal como conexión permanente.

### Qué se envía al paciente y qué ves tú

El servidor consulta la disponibilidad del calendario configurado y vuelve a comprobarla al reservar. Crea un evento **privado** llamado «Sesión online · Camila Leiva, psicóloga», con fecha, inicio y término en `America/Santiago`, modalidad telemática, instrucciones y enlace de conexión. Añade al paciente como asistente y solicita a Google el envío de la invitación con `sendUpdates=all`.

El evento aparece en el calendario de `t.frecuenciaamorosa@gmail.com` cuando se usa ese ID. Los bloqueos que crees en ese mismo calendario impiden reservas superpuestas. Esta instalación solo admite el calendario principal de `t.frecuenciaamorosa@gmail.com`. La aplicación comprueba también que el token pertenezca a esa cuenta; una autorización de otra cuenta se rechaza antes de consultar o modificar eventos.

Para recibir avisos en tu propio correo, configura las notificaciones de ese calendario en Google Calendar. Cada paciente controla las notificaciones de su calendario. Los recordatorios configurados en el evento corresponden a la cuenta organizadora; no sustituyen ni garantizan los recordatorios del paciente. Las invitaciones dependen de Google y pueden llegar a spam: no hay un servicio SMTP separado ni seguimiento de entrega.

Cada reserva solicita un **Google Meet distinto** mediante `conferenceDataVersion=1` y un `requestId` nuevo. No necesitas crear reuniones manualmente ni configurar `ONLINE_SESSION_URL`; si esa variable existe en un `.env` antiguo, se ignora. La cuenta y el calendario autorizados deben permitir crear Google Meet.

La aplicación crea primero un evento provisional **sin invitados**, espera a que Google entregue el enlace y después añade al paciente, actualiza la descripción y ubicación y solicita el envío a todos los asistentes. Así el paciente recibe una invitación inicial con el Meet listo. Si Google rechaza la creación de Meet o no termina a tiempo, se intenta eliminar el evento provisional y no se confirma la reserva. Si una operación queda incierta (por ejemplo, falla la actualización de invitaciones o la eliminación), se indica que hay que comprobar la reserva antes de reintentar. El correo depende de Google: no hay confirmación de entrega en bandeja de entrada.

## Si el evento aparece pero la invitación falla

No repitas la reserva: el evento puede existir aunque falle una etapa posterior. La web muestra «Reserva pendiente de revisión» si se creó el evento pero no se confirmó el envío. La aplicación no garantiza entrega del correo ni la verifica.

En el terminal del servidor busca la línea `[Agenda] etapa=...; HTTP=...; motivo=...`. Contiene únicamente códigos, nunca tokens, nombres de pacientes o respuestas completas de Google. Identifica si falló crear el evento, generar Meet, revertir un evento provisional o enviar la invitación.

Ejecuta `npm.cmd run check:google` para verificar autorización/disponibilidad y contar los eventos recientes con Meet e invitados. Es de solo lectura, no muestra datos de pacientes, no envía correos y revisa como máximo los 50 próximos eventos.

Para una reserva ya creada, abre ese evento en Google Calendar, comprueba el enlace de Meet y el correo del paciente en Invitados, guarda y elige enviar invitaciones si Google lo solicita. Esto permite gestionar ese evento sin duplicarlo. Los eventos anteriores no se reparan automáticamente al actualizar el código.

### Error 403 rateLimitExceeded al enviar una invitación

Este rechazo viene de Google y puede corresponder a límites de solicitudes o de uso del calendario/invitaciones. La aplicación reintenta únicamente rechazos explícitos 403 `rateLimitExceeded`/`userRateLimitExceeded` y 429, con espera exponencial y variación aleatoria, hasta cuatro intentos sobre **el mismo evento**. No crea otro evento ni otro Meet. Respeta `Retry-After` expresado en segundos o como fecha; si Google exige más de diez segundos, deja el envío pendiente en vez de reintentar antes de tiempo.

Si el límite persiste, el mensaje identifica la limitación y conserva la sesión para revisión. No hay una cola en segundo plano ni reenvío posterior garantizado. Espera a que Google permita enviar de nuevo y gestiona la invitación en el evento existente de Calendar. No repitas reservas para probar: eso genera más actividad. La consola de Google Cloud → Calendar API → Cuotas puede ayudar a distinguir límites de API; algunos límites de uso e invitaciones se gestionan aparte y no se eliminan aumentando cuotas. No se puede prometer un plazo de recuperación.

## Error al intercambiar la autorización de Google

El asistente muestra un mensaje específico y una línea `[OAuth] HTTP=...; motivo=...`, sin imprimir el secreto, código, token ni la descripción completa de Google. `invalid_client` requiere revisar el ID y el secreto del mismo cliente OAuth en `.env`, especialmente después de rotar el secreto. `invalid_grant` requiere reiniciar el asistente y autorizar desde el enlace nuevo, comprobando la URI de retorno. No copies credenciales a la plantilla pública ni compartas el `.env` para diagnosticar.

## Contenido y publicación pendientes

Faltan confirmar formación, trayectoria, precio, duración, horarios y condiciones de cambios/cancelación. Publicar aviso de privacidad y condiciones antes de abrir reservas. Se recogen nombre, correo y consentimiento; no se solicitan antecedentes clínicos ni se procesan pagos. Las reservas reales se guardan en Google Calendar y no hay un registro de auditoría separado del consentimiento.

Para incorporar la fotografía autorizada de Camila, agrega `public/camila.jpg`, `camila.jpeg`, `camila.png` o `camila.webp`. Se aceptan mayúsculas en el nombre y la extensión. Si solo hay una imagen JPG/JPEG/PNG/WebP en `public`, se usa aunque tenga otro nombre; si hay varias, usa el nombre `camila` para evitar ambigüedad. No basta con cambiar la extensión de un formato distinto: exporta la foto a uno de los formatos admitidos.

El retrato carga independientemente de Google. Después de copiar la foto, recarga la página; no es necesario volver a autorizar. En tu navegador local abre `http://localhost:3000/api/portrait`: debe mostrar la imagen. Si responde «Fotografía no disponible», revisa que el archivo esté en la carpeta `public` de la misma copia del proyecto que estás ejecutando. La imagen enviada solo como vista previa en el chat no se incorpora automáticamente al repositorio.

En producción usar HTTPS y **una sola instancia**. La cola evita reservas simultáneas dentro de esa instancia, pero no bloquea cambios manuales o aplicaciones externas en Google. Múltiples instancias requieren persistencia e idempotencia compartidas. Ante un timeout al crear un evento, comprobar Calendar antes de repetir para evitar duplicados. El límite por IP vive en memoria y debe complementarse con controles del proveedor. El sitio aún no está desplegado públicamente.

## Pruebas

```sh
npm test
```

Incluyen horarios de Chile, cruces de eventos, validación exclusivamente online, bloqueo de reservas sin configuración y solicitudes de Google con respuestas simuladas. Las pruebas simuladas nunca envían invitaciones ni sustituyen la validación con una cuenta real.

### Administrar reservas desde tu terminal

La fuente de las reservas sigue siendo Google Calendar; estos comandos consultan y modifican sus eventos reales. No necesitas tener el servidor local encendido. Usa tu `.env` local autorizado para `t.frecuenciaamorosa@gmail.com`, también si la web está publicada en Render. No publiques capturas de la lista: contiene nombres y correos de pacientes.

```powershell
# Próximos 90 días; muestra ID, horario, nombre y correo
npm.cmd run reservas

# Buscar por nombre, correo o ID dentro del período
npm.cmd run reservas -- listar --buscar "Paula"

# Consultar otro período (la fecha final no se incluye)
npm.cmd run reservas -- listar --desde 2026-10-01 --hasta 2026-12-01

# Copia el ID completo mostrado en la lista y sustituye ID_REAL
npm.cmd run reservas -- ver ID_REAL
npm.cmd run reservas -- mover ID_REAL 2026-11-10 15:00
npm.cmd run reservas -- cancelar ID_REAL
```

Las fechas del ejemplo deben reemplazarse por las que necesites. Para mover, usa una fecha futura y hora de Chile en formato `HH:MM`. Conserva la duración, invitados y Meet. Puedes acordar una hora fuera de las franjas publicadas. Comprueba eventos ocupados antes de modificar; Google Calendar no ofrece una operación atómica de comprobar y reservar, por lo que conviene evitar modificaciones simultáneas desde otros dispositivos.

Mover y cancelar muestran primero la reserva y piden escribir `CONFIRMAR` en la terminal. La cancelación elimina el evento activo de Calendar, libera su horario y solicita notificar a los invitados; no es una eliminación permanente de datos de Google. No existe borrado masivo ni confirmación automática. Si la reserva cambió desde la consulta, la operación se rechaza. Los eventos recurrentes se administran directamente en Calendar.

Solo administra eventos con el título que genera esta web (`Sesión online · Camila Leiva, psicóloga`); eventos renombrados deben revisarse directamente en Calendar. La lista incluye todas las páginas de resultados del período. Google puede limitar notificaciones: aceptar la modificación no prueba la entrega del correo. Si aparece un error o timeout, revisa el evento antes de repetir. Los cambios de Calendar se reflejan al volver a consultar la disponibilidad de la web.

Los iconos de interfaz son SVG lineales propios, incluidos en el HTML: no requieren cargar una biblioteca externa ni enviar datos de visitantes a servicios de iconos.

### Configurar y comprobar Google con un solo comando

```cmd
git pull origin main
npm.cmd run configurar:google
```

Este comando solicita el ID y el secreto del mismo cliente OAuth, guarda ambos solo en el `.env` privado, abre la autorización para `t.frecuenciaamorosa@gmail.com` y comprueba la conexión a Calendar. Pega el secreto en la entrada oculta de la terminal, no en el chat. No necesita un JSON de Google. Muestra la ruta del archivo que usa el asistente para evitar confundir diferentes copias del proyecto. Conserva los datos de horarios, duración y precio. El secreto se puede sustituir sin publicar archivos privados.

Cada paso se ejecuta en un proceso nuevo para leer los valores recién guardados. Si falla un paso, no continúa con el siguiente. Detén primero cualquier asistente de autorización anterior con Ctrl+C. Al terminar correctamente, inicia con `npm.cmd run dev`. La configuración de Render se actualiza aparte en Environment; este comando no modifica el servicio publicado.

### Agenda confirmada: miércoles y viernes

Sesiones de **55 minutos**, con inicios cada hora y 5 minutos de pausa:

| Día | Horas de inicio (Chile) | Último término |
| --- | --- | --- |
| Miércoles | 15:00, 16:00, 17:00, 18:00, 19:00 | 19:55 |
| Viernes mañana | 10:00, 11:00, 12:00 | 12:55 |
| Viernes tarde | 15:00, 16:00, 17:00, 18:00 | 18:55 |

Para aplicar esta agenda al `.env` existente sin cambiar credenciales ni precios:

```cmd
git pull origin main
npm.cmd run setup:agenda
npm.cmd run dev
```

El comando guarda la agenda confirmada sin preguntas y muestra solo las variables públicas de horario que también debes copiar a **Render → Environment**. Una plantilla nueva ya incluye estos horarios, pero actualizar Git no sobrescribe un `.env` existente ni las variables configuradas manualmente en Render. Guarda y reinicia/reimplanta después de cambiar las variables.

```env
SESSION_DURATION_MINUTES=55
AVAILABLE_WEEKDAYS=3,5
AVAILABLE_HOURS=
AVAILABLE_HOURS_BY_DAY='{"3":["15:00","16:00","17:00","18:00","19:00"],"5":["10:00","11:00","12:00","15:00","16:00","17:00","18:00"]}'
```

En el campo de Render de `AVAILABLE_HOURS_BY_DAY`, pega el JSON **sin las comillas simples exteriores**. La variable por día tiene prioridad sobre `AVAILABLE_HOURS`; no combina las horas del miércoles y viernes. Los demás días aparecen deshabilitados. El servidor vuelve a comprobar el día y la hora al reservar, y consulta los bloqueos de Google Calendar. Una configuración por día incompleta o inválida impide iniciar el servidor, para no abrir horas por error.

Las reservas ya hechas conservan su horario y duración; este cambio se aplica a la disponibilidad de nuevas reservas. Revisa las existentes antes de reprogramarlas. `setup:sessions` sigue disponible para configurar un horario común a todos los días: borra el horario por día para evitar que una configuración anterior tenga prioridad.

### Al cerrar VS Code

El asistente OAuth guarda el refresh token en `.env`; cerrar VS Code no revoca esa autorización. El servidor obtiene un access token nuevo usando ese refresh token al reiniciar y al vencer el access token. No necesitas ejecutar `configurar:google` en cada inicio: usa `npm.cmd run dev` localmente.

Si cierras la terminal que ejecuta el servidor local, `localhost` deja de responder. La web de Render funciona con su propio proceso y variables de Environment, independientemente de tu computador. El `.env` local no se copia a Render mediante Git. Un servicio gratuito puede suspenderse por inactividad; eso es distinto de revocar Google.

Si vuelve a fallar la agenda, ejecuta `npm.cmd run check:google` en el equipo afectado o consulta Render → Logs. La línea `[Agenda]` distingue problemas de cliente, autorización, cuenta y límites sin mostrar secretos. En modo OAuth de prueba, un refresh token con permisos Calendar puede expirar a los siete días; verifica el estado del proyecto en Google Auth Platform → Público antes de atribuir el fallo al cierre del editor. No regeneres credenciales ni cambies de cuenta sin revisar el diagnóstico.

Un error al consultar horarios ahora muestra un aviso de disponibilidad y permite reintentar la lectura. No se interpreta como una reserva enviada. Los errores de creación de reservas conservan sus advertencias de revisión para evitar duplicados.

### Vista previa desde el portafolio

La política `frame-ancestors` permite la página propia, el portafolio local en `http://localhost:3000` y `http://127.0.0.1:3000`, y el portafolio publicado en `https://pau.narvaez.workers.dev`. El origen público se incluye explícitamente en el código para que el despliegue de Render lo permita sin configurar otra variable. Las demás directivas CSP se conservan.

Si el portafolio añade otro dominio, agrega su origen exacto en Render → Environment → `PORTFOLIO_ORIGINS` y vuelve a desplegar. Se admiten varios orígenes HTTP/HTTPS separados por comas, sin rutas, parámetros ni comodines. Esta variable no contiene secretos. Las reservas y Google Calendar no requieren cambios para esta corrección.
## Panel privado de Camila

Abre `/admin` en el mismo dominio de la agenda. Requiere Node 24, la conexión de Google existente y estas tres variables privadas en el servidor.

- `ADMIN_DB` indica la ruta absoluta a un archivo SQLite en un directorio privado persistente, por ejemplo `/var/data/camila.sqlite`. Como alternativa a SQLite configura únicamente `ADMIN_DATABASE_URL` con la URL de PostgreSQL de Neon. Sin ninguna base el panel con contraseña permite solo consultar la agenda. Mantén una sola instancia de la aplicación.
- `ADMIN_TOKEN` es la contraseña del usuario `camila`. Guárdala en un gestor de contraseñas. Puedes reemplazarla y reiniciar para revocar el acceso.
- `ADMIN_KEY` cifra los registros. Consérvala por separado en un gestor de secretos. Si la pierdes no podrás recuperar las fichas. Cambiarla requiere migrar los datos.

Ejecuta dos veces `openssl rand -hex 32` en un entorno privado para generar valores distintos para el token y la clave. Nunca los subas a Git. Usa HTTPS y evita registrar cuerpos o cabeceras de autorización en el proxy. El panel se bloquea tras 15 minutos de inactividad y descarta cambios pendientes.

El plan gratuito de render.yaml usa almacenamiento efímero. Para producción usa Neon con una base dedicada o SQLite en un disco persistente. Limita el acceso, programa respaldos y prueba la restauración. Verifica los requisitos de privacidad y conservación de fichas clínicas antes de ingresar datos reales.

Elige una fecha en hora de Chile y abre una reserva individual de la web. Verifica el correo antes de escribir. Un mismo correo comparte ficha, incluso si lo usan varias personas. Un cambio de correo abre una ficha distinta. El historial reúne las sesiones guardadas y conserva la fecha registrada al guardar. Las notas no se envían a Google. El número sugerido continúa desde el mayor registrado y se puede editar para cargar sesiones antiguas.

Los cambios de disponibilidad se aplican a la fecha seleccionada en la web y no modifican eventos de Google ni la pauta semanal. Bloquear retira un inicio de la oferta pública. Para mover un horario, bloquea el original y habilita el nuevo. Las horas adicionales también se pueden ofrecer en días sin atención habitual.

### Activación y recuperación de cuentas en Neon

Con Neon, la cuenta anterior `camila` pasa a `c.leiva` y conserva su contraseña y fichas. En una instalación nueva solo esa cuenta toma el valor inicial de `ADMIN_TOKEN`. Las otras dos requieren activación individual. Mantén la conexión a Neon y la clave de cifrado.

- `p.narvaez` administra los accesos desde Usuarios y gestiona la agenda y las fichas.
- `c.leiva` gestiona citas, horarios y fichas.
- `m.celis` consulta disponibilidad y datos de contacto, agenda y cancela citas. No accede a las fichas ni modifica horarios.

Para activar o recuperar una cuenta, verifica la identidad de la persona. En SQL Editor de Neon, selecciona la rama y base de producción y ejecuta solo la línea que corresponda con la cuenta propietaria de la función.

```sql
SELECT public.codigo_agenda('p.narvaez');
SELECT public.codigo_agenda('m.celis');
SELECT public.codigo_agenda('c.leiva');
```

Entrega el código por un canal privado solo a su titular. Vence en diez minutos, admite cinco intentos y se invalida al emitir otro para esa cuenta. En /admin elige «Activar cuenta u olvidé mi contraseña», escribe el usuario, el código y dos veces la nueva contraseña. Esto invalida las sesiones de esa cuenta. Las contraseñas nunca se escriben en el editor SQL.

Suspender un usuario invalida su sesión en el servidor y los códigos pendientes. Reactivarlo conserva su contraseña. Los roles se definen en accounts.js.
