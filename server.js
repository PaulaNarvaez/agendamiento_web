import { createAdmin } from './admin.js';
import http from 'node:http';
import { frameAncestors } from './frame-policy.js';
import { weeklyHours } from './weekly-hours.js';
import { clientAddress } from './client-address.js';
import { readFile } from 'node:fs/promises';
import { findPortrait } from './portrait.js';
import { fileURLToPath } from 'node:url';
import { missingSettings, configurationReport, organizerConfigurationIssue, organizerEmail } from './configuration.js';
import { reserveWithMeet, createGoogleClient, googleDiagnostic, isGoogleRateLimit } from './calendar.js';
import { localDate, slotsFor, validDate, validateBooking, zone } from './scheduling.js';

const allowedFrameAncestors = frameAncestors(process.env.PORTFOLIO_ORIGINS);
const trustedHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isInteger(trustedHops) || trustedHops < 0 || trustedHops > 5) throw new Error('TRUST_PROXY_HOPS debe ser un entero de 0 a 5.');
const live = missingSettings().length === 0 && !organizerConfigurationIssue();
const { duration, days: weekdays, schedule } = weeklyHours();
if (live && (!Number.isFinite(Number(process.env.SESSION_PRICE_CLP)) || Number(process.env.SESSION_PRICE_CLP) < 0)) throw new Error('Precio no válido');
const google = createGoogleClient({ clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, refreshToken: process.env.GOOGLE_REFRESH_TOKEN, accountEmail: organizerEmail });
function enqueue(task) {
  const action = bookingQueue.then(task);
  bookingQueue = action.catch(() => {});
  return action;
}
const {ADMIN_DATABASE_URL, ADMIN_DB, ADMIN_KEY, ADMIN_TOKEN} = process.env;
let db, pg;
if (ADMIN_DB && ADMIN_DATABASE_URL) throw Error('Elige una sola base de fichas.');
if (ADMIN_DB || ADMIN_DATABASE_URL) {
  if (!/^[a-f0-9]{64}$/i.test(ADMIN_KEY || '') || !/^[a-f0-9]{64}$/i.test(ADMIN_TOKEN || '') || ADMIN_KEY === ADMIN_TOKEN)
    throw new Error('Configura ADMIN_KEY y ADMIN_TOKEN con secretos hexadecimales independientes de 32 bytes.');
}
if (ADMIN_DATABASE_URL) {
  const { openPostgres, databaseDiagnostic } = await import('./postgres.js');
  try { pg = await openPostgres(ADMIN_DATABASE_URL,Buffer.from(ADMIN_KEY,'hex'),ADMIN_TOKEN); }
  catch (error) { throw Error('No se pudo iniciar la base de la agenda. Diagnóstico: '+databaseDiagnostic(error)); }
}
if (ADMIN_DB) {
  const { DatabaseSync } = await import('node:sqlite');
  db = new DatabaseSync(ADMIN_DB);
}
const admin = createAdmin({db,pg,key:Buffer.from(ADMIN_KEY || '', 'hex'),token:ADMIN_TOKEN,schedule,duration,google,
  calendar:live && process.env.GOOGLE_CALENDAR_ID,available,enqueue,json,book});
async function book(input,res) {
  if (!input || !validateBooking(input) || input.date < localDate() || Date.parse(input.date) > Date.now() + 90 * 86400000) return json(res, 400, { error: 'Revisa tu nombre, correo y el horario seleccionado.' });
  return await enqueue(async () => {
    const slot = (await available(input.date)).find(s => s.hour === input.hour);
    if (!slot) return json(res, 409, { error: 'Este horario ya no está disponible. Elige otro.' });
    const { onlineUrl } = await reserveWithMeet(google, process.env.GOOGLE_CALENDAR_ID, input, slot);
    return json(res, 201, { booked: true, start: slot.start, onlineUrl, message: 'Tu reserva está registrada. Google Calendar enviará una invitación con tu enlace exclusivo de Google Meet.' });
  });
}
async function available(date, hours) {
  hours ??= (await admin.plan(date)).filter(s=>s.enabled).map(s=>s.hour);
  const candidates = slotsFor(date, hours, duration);
  if (!live || !candidates.length) return candidates;
  const data = await google('freeBusy', { method: 'POST', body: JSON.stringify({ timeMin: candidates[0].start, timeMax: candidates.at(-1).end, timeZone: zone, items: [{ id: process.env.GOOGLE_CALENDAR_ID }] }) });
  const calendar = data.calendars?.[process.env.GOOGLE_CALENDAR_ID];
  if (!calendar || calendar.errors?.length || !Array.isArray(calendar.busy)) throw new Error('Calendar availability unavailable');
  return slotsFor(date, hours, duration, calendar.busy);
}
let bookingQueue = Promise.resolve();
const rates = new Map();
function json(res, status, body) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); }
const root = fileURLToPath(new URL('./public/', import.meta.url));
const assets = { '/favicon.ico':['favicon.ico','image/x-icon'], '/admin':['admin.html','text/html'], '/admin.js':['admin.js','text/javascript'], '/admin.css':['admin.css','text/css'], '/': ['index.html','text/html'], '/styles.css': ['styles.css','text/css'], '/app.js': ['app.js','text/javascript'], '/sculpture.svg': ['sculpture.svg', 'image/svg+xml'], '/brand-emblem.png': ['brand-emblem.png', 'image/png'], '/brand-logo.svg': ['brand-logo.svg', 'image/svg+xml'] };
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', `default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors ${allowedFrameAncestors}; base-uri 'self'; form-action 'self'`);
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/admin') res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    if (url.pathname === '/api/admin') {
      try { return await admin.handle(req,res,clientAddress(req,trustedHops)); }
      catch { return json(res,503,{error:'No se pudo completar la operación. Revisa la conexión y la configuración.'}); }
    }
    if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { status: 'ok' });
    if (req.method === 'GET' && url.pathname === '/api/config') return json(res, 200, { bookingEnabled: live, duration: live ? duration : null, price: live ? Number(process.env.SESSION_PRICE_CLP) : null, modality: 'online', hasPortrait: Boolean(await findPortrait(root)), timeZone: zone, extraDates: live ? await admin.dates() : [], weekdays: live ? weekdays : [], today: localDate() });
    if (req.method === 'GET' && url.pathname === '/api/availability') {
      if (!live) return json(res, 503, { code: 'AGENDA_UNAVAILABLE', error: 'La agenda aún no está habilitada. No se pueden realizar reservas en este momento.' });
      const date = url.searchParams.get('date');
      if (!validDate(date) || date < localDate() || Date.parse(date) > Date.now() + 90 * 86400000) return json(res, 400, { error: 'Elige una fecha entre hoy y los próximos 90 días.' });
      try { return json(res, 200, { slots: await available(date) }); }
      catch (error) {
        console.error(googleDiagnostic(error));
        return json(res, 503, { code: 'AVAILABILITY_UNAVAILABLE', error: 'No pudimos consultar los horarios en este momento. Intenta nuevamente o coordina tu sesión por WhatsApp.' });
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/bookings') {
      if (!live) return json(res, 503, { code: 'AGENDA_UNAVAILABLE', error: 'La agenda aún no está habilitada. No se ha realizado ninguna reserva.' });
      if (req.headers['sec-fetch-site'] === 'cross-site' || (req.headers.origin && req.headers.origin !== `https://${req.headers.host}` && req.headers.origin !== `http://${req.headers.host}`)) return json(res, 403, { error: 'Solicitud no permitida.' });
      const address = clientAddress(req, trustedHops);
      const rate = rates.get(address);
      if (rate && rate.until > Date.now() && rate.count >= 8) return json(res, 429, { error: 'Demasiados intentos. Intenta nuevamente en unos minutos.' });
      rates.set(address, { count: rate && rate.until > Date.now() ? rate.count + 1 : 1, until: rate && rate.until > Date.now() ? rate.until : Date.now() + 600000 });
      if (rates.size > 10000) for (const [key, entry] of rates) if (entry.until < Date.now()) rates.delete(key);
      let body = '';
      for await (const chunk of req) { body += chunk; if (body.length > 4096) return json(res, 413, { error: 'Solicitud demasiado grande.' }); }
      let input;
      try { input = JSON.parse(body); } catch { return json(res, 400, { error: 'Solicitud no válida.' }); }
      return await book(input,res);

    }
    if (req.method === 'GET' && ['/api/portrait', '/camila.jpg'].includes(url.pathname)) {
      const portrait = await findPortrait(root);
      if (!portrait) return json(res, 404, { error: 'Fotografía no disponible.' });
      const data = await readFile(root + portrait.name);
      res.writeHead(200, { 'Content-Type': portrait.type, 'Cache-Control': 'no-store' });
      return res.end(data);
    }
    if (req.method === 'GET' && assets[url.pathname]) {
      const [file, type] = assets[url.pathname];
      const data = await readFile(root + file);
      if (type === 'text/html') res.setHeader('Cache-Control', 'no-cache');
      res.writeHead(200, { 'Content-Type': type.startsWith('image/') ? type : `${type}; charset=utf-8` }); return res.end(data);
    }
    json(res, 404, { error: 'No encontrado.' });
  } catch (error) {
    if (error.code === 'ENOENT') return json(res, 404, { error: 'No encontrado.' });
    console.error(googleDiagnostic(error));
    if (error.reservationNeedsReview) return json(res, 503, {
      code: isGoogleRateLimit(error) ? 'INVITATION_RATE_LIMITED' : 'INVITATION_UNCONFIRMED',
      reservationNeedsReview: true,
      onlineUrl: error.onlineUrl,
      error: isGoogleRateLimit(error)
        ? 'La sesión está registrada, pero Google limitó temporalmente el envío de la invitación. No vuelvas a reservar: contacta con la profesional para gestionar la invitación del evento existente cuando Google permita enviarla.'
        : 'La sesión se creó en el calendario, pero no pudimos confirmar el envío de la invitación. No vuelvas a reservar: contacta con la profesional para revisar el evento y enviar la invitación.',
    });
    if (error.code === 'MEET_UNAVAILABLE') return json(res, 503, { error: 'Google no pudo generar la videollamada. El evento provisional se eliminó y la reserva no se confirmó. Intenta nuevamente más tarde.' });
    console.error('No se pudo completar la operación con el servicio de agenda.');
    json(res, 503, { error: 'No pudimos confirmar la operación. Antes de reintentar, revisa tu correo o consulta con la profesional para comprobar si existe una reserva y evitar duplicados.' });
  }
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? `El puerto ${process.env.PORT || 3000} está ocupado. Cierra la otra instancia o cambia PORT en .env.` : 'No se pudo iniciar el servidor.');
  process.exitCode = 1;
});
server.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => {
  console.log(`\nCamila Leiva | Psicología online\n`);
  console.log(`  Local: http://localhost:${server.address().port}`);
  console.log(`  Estado: ${live ? 'Google Calendar configurado' : 'Reservas deshabilitadas: falta completar la configuración'}`);
  if (!live) console.log(`\n${configurationReport()}`);
  console.log('\nAbre la URL en tu navegador. Para detener: Ctrl+C.\n');
});

// Verifica el ingreso en el propio servidor sin registrar credenciales ni citas.
if (ADMIN_TOKEN && live) server.once('listening', async () => {
  try {
    const today=localDate();
    if (pg) {
      console.log('Panel profesional conectado a PostgreSQL');
    } else {
      const url = 'http://127.0.0.1:' + server.address().port + '/api/admin';
      const login = await fetch(url, {method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
        headers:{'content-type':'application/json','x-admin-user':'camila',authorization:'Bearer '+ADMIN_TOKEN},
        body:JSON.stringify({action:'login'})});
      if (!login.ok) throw Error();
      const {readOnly} = await login.json();
      console.log('Panel profesional activo en modo ' + (readOnly ? 'consulta' : 'edición'));
    }
    const {listSessions} = await import('./reservations.js');
    await listSessions(google,process.env.GOOGLE_CALENDAR_ID,today,new Date(Date.parse(today)+86400000).toISOString().slice(0,10));
    console.log('Panel profesional conectado a Calendar');
  } catch { console.warn('No se pudo verificar el acceso profesional o Calendar.'); }
});
