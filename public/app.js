// app.js - logica del frontend (portal banco de alimentos)
const SESSION_KEY = 'banco_session';
const MODULE_KEY = 'banco_module';
const REPORTE_KEY = 'banco_reporte';

let token = null;
let role = null;
let orgId = null;
let currentUser = null;
let reporteActual = localStorage.getItem(REPORTE_KEY) || 'pivot';

function saveSession(data) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      token: data.token,
      username: data.username,
      role: data.role,
      orgId: data.orgId || null,
      idDonante: data.idDonante || null
    }));
  } catch (_) {}
}

function clearSession() {
  token = null; role = null; orgId = null; currentUser = null;
  try {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(MODULE_KEY);
    localStorage.removeItem(REPORTE_KEY);
  } catch (_) {}
}

function isTokenExpired(jwtToken) {
  try {
    const parts = String(jwtToken || '').split('.');
    if (parts.length !== 3) return true;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (payload.exp && Date.now() >= payload.exp * 1000) return true;
    return false;
  } catch (_) {
    return true;
  }
}

async function api(path, opts = {}) {
  opts.headers = opts.headers || {};
  opts.cache = 'no-store';
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (opts.body && !opts.headers['Content-Type']) opts.headers['Content-Type'] = 'application/json';
  const r = await fetch(path, opts);
  const text = await r.text();
  if (r.status === 401 && token && !String(path).startsWith('/api/auth/login')) {
    clearSession();
    setNavSession(false);
    document.getElementById('workspace')?.classList.add('hidden');
  }
  try { return { status: r.status, data: JSON.parse(text) }; }
  catch { return { status: r.status, data: text }; }
}

function openAuth(tab) { document.getElementById('authModal').style.display = 'flex'; switchAuth(tab || 'login'); }
function closeAuth() { document.getElementById('authModal').style.display = 'none'; }
function fillDemo(user, pass) {
  document.getElementById('user').value = user;
  document.getElementById('pass').value = pass;
  document.getElementById('loginMsg').textContent = '';
}
function switchAuth(tab) {
  document.getElementById('authLogin').classList.toggle('hidden', tab !== 'login');
  document.getElementById('authRegister').classList.toggle('hidden', tab !== 'register');
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabReg').classList.toggle('active', tab === 'register');
  if (tab === 'register' && !document.querySelector('.food-btn.active')) setRegType('donante');
}

async function login() {
  return doLogin(document.getElementById('user').value, document.getElementById('pass').value);
}

// applySessionUI: configura la interfaz segun el rol del usuario autenticado.
function applySessionUI(data, fromRestore = false) {
  token = data.token;
  role = data.role;
  orgId = data.orgId || null;
  currentUser = data.username || null;
  setNavSession(true);
  if (role === 'Donante') {
    // El donante no ve los modulos internos: solo su portal.
    document.getElementById('workspace').classList.add('hidden');
    showPortal();
  } else if (role === 'Representante') {
    // La organizacion solo ve su portal: captura de solicitudes e historial.
    document.getElementById('workspace').classList.add('hidden');
    openView('organizaciones');
    const aviso = document.getElementById('orgAviso');
    if (aviso) {
      aviso.textContent = orgId ? '' : 'Tu cuenta no está vinculada a una organización. Contacta al administrador.';
      aviso.classList.toggle('hidden', !!orgId);
    }
  } else {
    document.getElementById('workspace').classList.remove('hidden');
    document.getElementById('modulos')?.classList.remove('hidden');
    document.getElementById('cardPersonal')?.classList.toggle('hidden', role !== 'Administrador');
    const who = document.getElementById('who');
    if (who) who.textContent = (data.username || '') + ' (' + role + ')';
    loadKpis(); loadLotes(); loadSolicitudes();
    const savedMod = fromRestore ? localStorage.getItem(MODULE_KEY) : null;
    if (savedMod && (savedMod !== 'usuarios' || role === 'Administrador')) {
      show(savedMod);
    } else if (!fromRestore) {
      document.getElementById('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

// restoreSession: mantiene la sesion activa al recargar la pagina (F5).
function restoreSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || !saved.token || !saved.role || isTokenExpired(saved.token)) {
      clearSession();
      return false;
    }
    applySessionUI(saved, true);
    return true;
  } catch (_) {
    clearSession();
    return false;
  }
}

// doLogin: valida credenciales y decide a donde va el usuario segun su rol.
async function doLogin(u, p) {
  const res = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username: u, password: p }) });
  if (res.status !== 200) {
    document.getElementById('loginMsg').textContent = 'Credenciales invalidas';
    return false;
  }
  saveSession(res.data);
  closeAuth();
  applySessionUI(res.data, false);
  return true;
}

// setNavSession: cambia el enlace de acceso por "Cerrar sesion" al entrar.
function setNavSession(logged) {
  const a = document.getElementById('navAuth');
  if (!a) return;
  if (logged) {
    a.textContent = 'Cerrar sesión';
    a.className = 'btn-registrar compact';
    a.onclick = function () { logout(); return false; };
  } else {
    a.textContent = 'Registrarse';
    a.className = 'btn';
    a.onclick = function () { openAuth('register'); return false; };
  }
}

// ---------- Navegacion principal (glass dock) ----------
// Cada vista publica agrupa una o varias secciones; openView muestra solo la elegida.
const VIEWS = {
  inicio: ['inicio', 'proceso', 'impacto', 'donantes'],
  donantes: ['portalDonante'],
  organizaciones: ['orgPublico', 'portalOrganizacion'],
  almacen: ['almacenPublico'],
  beneficiados: ['beneficiados']
};

function openView(name) {
  Object.values(VIEWS).flat().forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
  (VIEWS[name] || []).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
  });
  document.querySelectorAll('.dock-item').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (name === 'inicio') loadInicio();
  if (name === 'organizaciones') {
    const esOrg = !!(token && role === 'Representante' && orgId);
    document.getElementById('orgPublico').classList.toggle('hidden', esOrg);
    document.getElementById('portalOrganizacion').classList.toggle('hidden', !esOrg);
    if (esOrg) loadPortalOrganizacion();
    else loadOrgPublico();
  }
  if (name === 'almacen') loadAlmacenPublico();
  if (name === 'beneficiados') loadBeneficiados();
  if (name === 'donantes') {
    const esDonante = !!(token && role === 'Donante');
    if (esDonante) {
      document.getElementById('portalGuest').classList.add('hidden');
      document.getElementById('portalDash').classList.remove('hidden');
      loadPortal();
    } else {
      document.getElementById('portalGuest').classList.remove('hidden');
      document.getElementById('portalDash').classList.add('hidden');
      loadDonantesPublico();
    }
  }
}

function logout() { clearSession(); location.reload(); }

function toggle(id) { document.getElementById(id).classList.toggle('hidden'); }

function show(name) {
  if (!token) { openAuth('login'); return; }
  if (name === 'usuarios' && role !== 'Administrador') return;
  try { localStorage.setItem(MODULE_KEY, name); } catch (_) {}
  document.querySelectorAll('#workspace section').forEach(s => { if (s.id && s.id !== 'modulos') s.classList.add('hidden'); });
  const sec = document.getElementById(name);
  if (sec) sec.classList.remove('hidden');
  if (name === 'gestionDonantes') loadDonantes();
  if (name === 'organizaciones') loadOrgs();
  if (name === 'alimentos') loadAlimentos();
  if (name === 'lotes') loadLotes();
  if (name === 'solicitudes') loadSolicitudes();
  if (name === 'salidas') loadSalidas();
  if (name === 'reportes') loadReporte(reporteActual);
}

async function loadKpis() {
  const l = await api('/api/lotes'); const s = await api('/api/solicitudes'); const sal = await api('/api/salidas');
  const kL = document.getElementById('kLotes'); if (kL) kL.textContent = Array.isArray(l.data) ? l.data.length : '-';
  const kS = document.getElementById('kSol'); if (kS) kS.textContent = Array.isArray(s.data) ? s.data.length : '-';
  const kA = document.getElementById('kSal'); if (kA) kA.textContent = Array.isArray(sal.data) ? sal.data.length : '-';
}

async function loadLotes() {
  const res = await api('/api/lotes');
  const tbody = document.querySelector('#lotesTbl tbody'); if (!tbody) return;
  tbody.innerHTML = '';
  (res.data || []).forEach(l => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${esc(l.IdLote)}</td><td>${esc(l.Alimento)}</td><td>${esc(l.Existencia)}</td><td>${esc(fmtFecha(l.Caducidad))}</td><td>${esc(l.Donante)}</td>`;
    tbody.appendChild(tr);
  });
  loadKpis();
}
async function recibirLote() {
  const body = { idDonante: parseInt(document.getElementById('lDon').value, 10), idAlimento: parseInt(document.getElementById('lAli').value, 10), caducidad: document.getElementById('lCad').value, existencia: parseInt(document.getElementById('lExi').value, 10) };
  const res = await api('/api/lotes', { method: 'POST', body: JSON.stringify(body) });
  document.getElementById('loteMsg').textContent = res.status === 200 ? res.data.mensaje : (res.data.error || 'Error');
  if (res.status === 200) { loadLotes(); refreshReporteSiVisible(); loadInicio(); }
}
async function loadSolicitudes() {
  const res = await api('/api/solicitudes');
  const tbody = document.querySelector('#solTbl tbody'); if (!tbody) return;
  tbody.innerHTML = '';
  (res.data || []).forEach(s => {
    const tr = document.createElement('tr');
    const btn = s.Estado === 'Pendiente' ? `<button onclick="surtir(${s.IdSolicitud})">Surtir</button>` : '';
    tr.innerHTML = `<td>${s.Folio}</td><td>${s.Organizacion}</td><td>${s.Estado}</td><td>${btn}</td>`;
    tbody.appendChild(tr);
  });
  loadKpis();
}
async function registrarSolicitud() {
  const body = { idOrganizacion: parseInt(document.getElementById('sOrg').value, 10), idAlimento: parseInt(document.getElementById('sAli').value, 10), cantidad: parseInt(document.getElementById('sCant').value, 10) };
  const res = await api('/api/solicitudes', { method: 'POST', body: JSON.stringify(body) });
  document.getElementById('solMsg').textContent = res.status === 200 ? res.data.mensaje : (res.data.error || 'Error');
  if (res.status === 200) loadSolicitudes();
}
async function surtir(id) {
  const res = await api('/api/solicitudes/' + id + '/surtir', { method: 'POST' });
  alert(res.status === 200 ? res.data.mensaje : (res.data.error || 'Error'));
  loadSolicitudes(); loadLotes(); loadSalidas(); refreshReporteSiVisible(); loadInicio();
}
async function loadSalidas() {
  const res = await api('/api/salidas');
  const tbody = document.querySelector('#salTbl tbody'); if (!tbody) return;
  tbody.innerHTML = '';
  (res.data || []).forEach(s => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${esc(s.IdSalida)}</td><td>${esc(s.Alimento)}</td><td>${esc(s.Donante)}</td><td>${esc(s.Cantidad)}</td><td>${esc(fmtFecha(s.Fecha))}</td>`;
    tbody.appendChild(tr);
  });
  loadKpis();
}
async function loadReporte(tipo) {
  const map = { pivot: '/api/reportes/pivot', vigencia: '/api/reportes/vigencia', ranking: '/api/reportes/ranking', fragmentacion: '/api/reportes/fragmentacion' };
  const clave = map[tipo] ? tipo : (map[reporteActual] ? reporteActual : 'pivot');
  reporteActual = clave;
  try { localStorage.setItem(REPORTE_KEY, clave); } catch (_) {}
  const cont = document.getElementById('reporte');
  if (cont) cont.textContent = 'Cargando reporte…';
  const res = await api(map[clave]);
  if (!cont) return;
  if (clave === 'fragmentacion' && res.status === 200) {
    cont.innerHTML = `<h3 style="margin-top:14px;">Lotes_2025</h3>${tablaHtml(res.data.lotes_2025)}<h3 style="margin-top:18px;">Lotes_2026</h3>${tablaHtml(res.data.lotes_2026)}`;
  } else {
    renderTabla(cont, res);
  }
}
function refreshReporteSiVisible() {
  const sec = document.getElementById('reportes');
  if (sec && !sec.classList.contains('hidden')) loadReporte(reporteActual);
}

// Tablas de solo lectura para Reportes y Descifrados.
// Convierte el arreglo que devuelve la API en una tabla con el estilo global de la pagina.
function tablaHtml(filas) {
  if (!Array.isArray(filas) || filas.length === 0) return '<p class="msg">Sin datos para mostrar.</p>';
  const cols = Object.keys(filas[0]);
  const titulo = c => c.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  const celda = (c, v) => {
    if (c === 'Vigencia') {
      const cls = v === 'Caducado' ? 'bad' : v === 'Por caducar' ? 'warn' : 'ok';
      return `<span class="badge ${cls}">${esc(v)}</span>`;
    }
    if (/^(Recepcion|Caducidad|Fecha)/.test(c)) return esc(fmtFecha(v));
    return esc(v == null ? '—' : v);
  };
  return `<div style="overflow-x:auto;"><table><thead><tr>${cols.map(c => `<th>${esc(titulo(c))}</th>`).join('')}</tr></thead>`
    + `<tbody>${filas.map(f => `<tr>${cols.map(c => `<td>${celda(c, f[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function renderTabla(cont, res) {
  cont.classList.remove('hidden');
  cont.innerHTML = res.status === 200 ? tablaHtml(res.data) : `<p class="msg">${esc((res.data && res.data.error) || 'Error al cargar los datos')}</p>`;
}

// Donantes
let donantesData = [];
async function loadDonantes() {
  const res = await api('/api/donantes');
  donantesData = res.data || [];
  renderDonantes(donantesData);
}
function renderDonantes(list) {
  const tbody = document.querySelector('#donTbl tbody'); if (!tbody) return;
  tbody.innerHTML = '';
  (list || []).forEach(d => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${d.IdDonante}</td><td>${d.Nombre}</td><td>${d.Correo}</td><td>••••••••</td>`;
    tbody.appendChild(tr);
  });
}
function filtrarDonantes() {
  const q = (document.getElementById('donSearch').value || '').toLowerCase();
  const filtered = donantesData.filter(d => (d.Nombre || '').toLowerCase().includes(q) || (d.Correo || '').toLowerCase().includes(q));
  renderDonantes(filtered);
}
async function registrarDonante() {
  const body = { nombre: document.getElementById('dNom').value, correo: document.getElementById('dCor').value, identificadorFiscal: document.getElementById('dFis').value };
  const res = await api('/api/donantes', { method: 'POST', body: JSON.stringify(body) });
  document.getElementById('donMsg').textContent = res.status === 200 ? res.data.mensaje : (res.data.error || 'Error');
  if (res.status === 200) { loadDonantes(); document.getElementById('formDon').classList.add('hidden'); }
}
async function loadDonantesDesc() {
  const res = await api('/api/donantes/descifrados');
  renderTabla(document.getElementById('donDesc'), res);
}

// Organizaciones
async function loadOrgs() {
  const res = await api('/api/organizaciones');
  const tbody = document.querySelector('#orgTbl tbody'); if (!tbody) return;
  tbody.innerHTML = '';
  (res.data || []).forEach(o => { const tr = document.createElement('tr'); tr.innerHTML = `<td>${o.IdOrganizacion}</td><td>${o.Nombre}</td><td>${o.Zona}</td>`; tbody.appendChild(tr); });
}
async function registrarOrg() {
  const body = { nombre: document.getElementById('oNom').value, zona: document.getElementById('oZon').value, documento: document.getElementById('oDoc').value };
  const res = await api('/api/organizaciones', { method: 'POST', body: JSON.stringify(body) });
  document.getElementById('orgMsg').textContent = res.status === 200 ? res.data.mensaje : (res.data.error || 'Error');
  if (res.status === 200) loadOrgs();
}
async function loadOrgsDesc() {
  const res = await api('/api/organizaciones/descifradas');
  renderTabla(document.getElementById('orgDesc'), res);
}

// Alimentos
async function loadAlimentos() {
  const res = await api('/api/alimentos');
  const tbody = document.querySelector('#aliTbl tbody'); if (!tbody) return;
  tbody.innerHTML = '';
  (res.data || []).forEach(a => { const tr = document.createElement('tr'); tr.innerHTML = `<td>${a.IdAlimento}</td><td>${a.Nombre}</td><td>${a.Unidad}</td>`; tbody.appendChild(tr); });
}
async function registrarAlimento() {
  const body = { nombre: document.getElementById('aNom').value, unidad: document.getElementById('aUni').value };
  const res = await api('/api/alimentos', { method: 'POST', body: JSON.stringify(body) });
  document.getElementById('aliMsg').textContent = res.status === 200 ? res.data.mensaje : (res.data.error || 'Error');
  if (res.status === 200) loadAlimentos();
}
// ---------- Carrusel ----------
let slideIdx = 0;
setInterval(() => {
  const slides = document.querySelectorAll('.slide');
  if (!slides.length) return;
  slides[slideIdx].classList.remove('active');
  slideIdx = (slideIdx + 1) % slides.length;
  slides[slideIdx].classList.add('active');
}, 4000);

// ---------- Registro de personal interno (solo Administrador) ----------
async function registrarUsuario() {
  const msg = document.getElementById('regMsg');
  const username = (document.getElementById('rUser').value || '').trim();
  const password = document.getElementById('rPass').value || '';
  const email = (document.getElementById('rEmail').value || '').trim();
  const roleVal = document.getElementById('rRole').value;
  if (!username || !email || !password) {
    msg.textContent = 'Usuario, correo y contraseña son obligatorios';
    return;
  }
  if (password.length < 6) {
    msg.textContent = 'La contraseña debe tener al menos 6 caracteres';
    return;
  }
  const res = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password, email, role: roleVal })
  });
  msg.textContent = res.status === 200 ? res.data.mensaje : (res.data.error || 'Error');
  if (res.status === 200) {
    document.getElementById('rUser').value = '';
    document.getElementById('rPass').value = '';
    document.getElementById('rEmail').value = '';
  }
}

// ---------- Registro publico ----------
function setRegType(type) {
  document.getElementById('regDonante').classList.add('hidden');
  document.getElementById('regOrg').classList.add('hidden');
  if (type === 'donante') document.getElementById('regDonante').classList.remove('hidden');
  if (type === 'organizacion') document.getElementById('regOrg').classList.remove('hidden');
  document.querySelectorAll('.food-btn').forEach(b => b.classList.toggle('active', b.dataset.type === type));
}

// Frutas y verduras animadas: siguen al cursor en los botones de registro
function initFoodCritters() {
  document.addEventListener('mousemove', (e) => {
    const modal = document.getElementById('authModal');
    if (!modal || modal.style.display === 'none') return;
    document.querySelectorAll('.critter').forEach(c => {
      const r = c.parentElement.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.min(5, Math.hypot(dx, dy) / 16);
      const ang = Math.atan2(dy, dx);
      const tilt = Math.max(-10, Math.min(10, dx / 12));
      c.style.transform = `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist}px) rotate(${tilt}deg)`;
    });
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initFoodCritters);
else initFoodCritters();

async function registrarDonantePub() {
  const nombre = (document.getElementById('rdNom').value || '').trim();
  const correo = (document.getElementById('rdCor').value || '').trim();
  const identificadorFiscal = (document.getElementById('rdFis').value || '').trim();
  const password = document.getElementById('rdPass').value || '';
  const msg = document.getElementById('regDonMsg');
  if (!nombre || !correo || !password) {
    msg.textContent = 'Nombre, correo y contraseña son obligatorios';
    return;
  }
  if (password.length < 6) {
    msg.textContent = 'La contraseña debe tener al menos 6 caracteres';
    return;
  }
  const res = await api('/api/donantes/registro', {
    method: 'POST',
    body: JSON.stringify({ nombre, correo, identificadorFiscal, password })
  });
  if (res.status !== 200) {
    msg.textContent = res.data.error || 'No se pudo completar el registro';
    return;
  }
  msg.textContent = res.data.mensaje;
  // Acceso automatico al portal del donante con la cuenta recien creada.
  await doLogin(correo, password);
}
async function registrarOrgPub() {
  const msg = document.getElementById('regOrgMsg');
  const nombre = (document.getElementById('roNom').value || '').trim();
  const zona = (document.getElementById('roZon').value || '').trim();
  const documento = (document.getElementById('roDoc').value || '').trim();
  const email = (document.getElementById('roEmail').value || '').trim();
  const password = document.getElementById('roPass').value || '';
  if (!nombre || !zona) { msg.textContent = 'Nombre y zona son obligatorios'; return; }
  if (!email) { msg.textContent = 'El correo electrónico es obligatorio'; return; }
  if (password.length < 6) { msg.textContent = 'La contraseña debe tener al menos 6 caracteres'; return; }
  const res = await api('/api/organizaciones/registro', {
    method: 'POST',
    body: JSON.stringify({ nombre, zona, documento, email, password })
  });
  if (res.status !== 200) {
    msg.textContent = res.data.error || 'No se pudo completar el registro';
    return;
  }
  msg.textContent = 'Organización registrada. Entrando a tu portal…';
  await doLogin(email, password);
}
// ---------- Portal del donante ----------
// loadPortal: trae perfil, indicadores, lotes y destinos del donante autenticado.
async function loadPortal() {
  const res = await api('/api/portal/mi-panel');
  if (res.status !== 200) {
    document.getElementById('portalDash').classList.add('hidden');
    document.getElementById('portalGuest').classList.remove('hidden');
    return;
  }
  renderPortal(res.data);
}

// fmtFecha: presenta las fechas de SQL en formato corto (es-MX).
// Las columnas DATE llegan como ISO en UTC; se arma la fecha con sus propios
// componentes para evitar que la zona horaria recorra el dia anterior.
function fmtFecha(v) {
  if (!v) return '—';
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v);
  return isNaN(d.getTime()) ? v : d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}

// renderPortal: pinta el panel del donante (indicadores y tablas de trazabilidad).
function renderPortal(d) {
  document.getElementById('portalGuest').classList.add('hidden');
  document.getElementById('portalDash').classList.remove('hidden');

  // Preparar el formulario de registro de lotes (fechas y catalogo de alimentos).
  const plRec = document.getElementById('plRecepcion');
  if (plRec && !plRec.value) plRec.value = new Date().toISOString().slice(0, 10);
  const plCad = document.getElementById('plCaducidad');
  if (plCad && plRec) plCad.min = plRec.value;
  const selAlimento = document.getElementById('plAlimento');
  if (selAlimento && !selAlimento.options.length) loadPortalAlimentos();

  document.getElementById('pdNombre').textContent = d.perfil.Nombre;
  document.getElementById('pdCorreo').textContent = d.perfil.Correo || '';
  document.getElementById('pkLotes').textContent = d.kpis.Lotes;
  document.getElementById('pkDonado').textContent = d.kpis.Donado;
  document.getElementById('pkDist').textContent = d.kpis.Distribuido;
  document.getElementById('pkOrg').textContent = d.kpis.Organizaciones;

  const tbLotes = document.querySelector('#pdLotesTbl tbody');
  tbLotes.innerHTML = '';
  (d.lotes || []).forEach(l => {
    const cls = l.Vigencia === 'Caducado' ? 'bad' : (l.Vigencia === 'Por caducar' ? 'warn' : 'ok');
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${l.IdLote}</td><td>${l.Alimento}</td><td>${fmtFecha(l.Recepcion)}</td><td>${fmtFecha(l.Caducidad)}</td><td>${l.Donado} ${l.Unidad}</td><td>${l.Distribuido}</td><td>${l.Existencia}</td><td><span class="badge ${cls}">${l.Vigencia}</span></td>`;
    tbLotes.appendChild(tr);
  });
  document.getElementById('pdLotesMsg').classList.toggle('hidden', (d.lotes || []).length > 0);

  const tbDest = document.querySelector('#pdDestTbl tbody');
  tbDest.innerHTML = '';
  (d.destinos || []).forEach(x => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${x.Folio}</td><td>${x.Organizacion}</td><td>${x.Zona}</td><td>${x.Alimento}</td><td>${x.Cantidad}</td><td>${fmtFecha(x.Fecha)}</td>`;
    tbDest.appendChild(tr);
  });
  document.getElementById('pdDestMsg').classList.toggle('hidden', (d.destinos || []).length > 0);
}

// showPortal: lleva al usuario a la seccion del portal y carga sus datos.
function showPortal() {
  openView('donantes');
}

// loadPortalAlimentos: llena el select con el catalogo (nombre y unidad de medida).
async function loadPortalAlimentos(selectedId) {
  const sel = document.getElementById('plAlimento');
  if (!sel) return;
  const res = await api('/api/alimentos');
  const list = Array.isArray(res.data) ? res.data : [];
  sel.innerHTML = list.map(a => `<option value="${a.IdAlimento}">${esc(a.Nombre)} (${esc(a.Unidad)})</option>`).join('');
  if (selectedId) sel.value = String(selectedId);
}

// registrarLoteDonante: recepcion de un lote donado por el usuario autenticado.
async function registrarLoteDonante() {
  const idAlimento = parseInt(document.getElementById('plAlimento').value, 10);
  const recepcion = document.getElementById('plRecepcion').value;
  const caducidad = document.getElementById('plCaducidad').value;
  const existencia = parseInt(document.getElementById('plExistencia').value, 10);
  const msg = document.getElementById('plMsg');
  msg.textContent = '';
  if (!idAlimento || !recepcion || !caducidad || !existencia) {
    msg.textContent = 'Completa alimento, fechas y existencia';
    return;
  }
  if (caducidad < recepcion) { msg.textContent = 'La caducidad no puede ser anterior a la recepción'; return; }
  if (existencia <= 0) { msg.textContent = 'La existencia debe ser mayor a cero'; return; }

  const res = await api('/api/portal/lotes', {
    method: 'POST',
    body: JSON.stringify({ idAlimento, recepcion, caducidad, existencia })
  });
  if (res.status !== 200) { msg.textContent = res.data.error || 'No se pudo registrar el lote'; return; }
  msg.textContent = 'Lote registrado correctamente';
  document.getElementById('plExistencia').value = '';
  await loadPortal();
  await loadPortalAlimentos(idAlimento);
}

// agregarAlimentoDonante: agrega un alimento nuevo al catalogo con su unidad.
async function agregarAlimentoDonante() {
  const nombre = (document.getElementById('naNombre').value || '').trim();
  const unidad = (document.getElementById('naUnidad').value || '').trim();
  const msg = document.getElementById('naMsg');
  if (!nombre || !unidad) { msg.textContent = 'Escribe el nombre y la unidad'; return; }
  const res = await api('/api/portal/alimentos', {
    method: 'POST',
    body: JSON.stringify({ nombre, unidad })
  });
  if (res.status !== 200) { msg.textContent = res.data.error || 'No se pudo agregar el alimento'; return; }
  msg.textContent = res.data.mensaje || 'Alimento agregado';
  document.getElementById('naNombre').value = '';
  document.getElementById('naUnidad').value = '';
  await loadPortalAlimentos(res.data.idAlimento);
}

// ---------- Vistas publicas: organizaciones y almacen ----------
// loadOrgPublico: consulta el resumen de impacto por organizacion y pinta la ventana.
// Usa /api/organizaciones/resumen para mostrar solicitudes surtidas, alimentos
// entregados y la ultima entrega, ademas del nombre y la zona.
let orgData = [];
let orgZona = 'Todas';

// esc: neutraliza caracteres HTML antes de insertar datos de la base en el DOM.
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- Imagenes de los portales publicos ----------
// Por que: las tarjetas de Organizaciones y Donantes deben mostrar una imagen
// representativa de cada aliado. El mapa usa el nombre normalizado (sin acentos
// ni mayusculas) para no depender del Id; si el registro es nuevo, se usa una
// ilustracion generica local.
function normalizaNombre(v) {
  return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

const FOTOS_DONANTES = {
  'supermercado la central': '/img/portal/donantes/supermercado-la-central.jpg',
  'panaderia el trigo': '/img/portal/donantes/panaderia-el-trigo.jpg',
  'granja san jose': '/img/portal/donantes/granja-san-jose.jpg',
  'lacteos del valle': '/img/portal/donantes/lacteos-del-valle.jpg'
};

const FOTOS_ORGANIZACIONES = {
  'comedor comunitario norte': '/img/portal/organizaciones/comedor-comunitario-norte.jpg',
  'casa hogar esperanza': '/img/portal/organizaciones/casa-hogar-esperanza.jpg',
  'albergue centro': '/img/portal/organizaciones/albergue-centro.jpg',
  'asilo buen pastor': '/img/portal/organizaciones/asilo-buen-pastor.jpg'
};

function fotoPortal(nombre, tipo) {
  const esDonante = tipo === 'donante';
  const mapa = esDonante ? FOTOS_DONANTES : FOTOS_ORGANIZACIONES;
  const carpeta = esDonante ? 'donantes' : 'organizaciones';
  return mapa[normalizaNombre(nombre)] || `/img/portal/${carpeta}/generica.svg`;
}

async function loadOrgPublico() {
  const grid = document.getElementById('orgCards');
  if (!grid) return;
  const cta = document.getElementById('orgCta');
  if (cta) cta.classList.toggle('hidden', !!token);
  grid.innerHTML = '<p class="msg">Cargando organizaciones…</p>';
  const err = document.getElementById('orgError');
  if (err) { err.classList.add('hidden'); err.textContent = ''; }
  const res = await api('/api/organizaciones/resumen');
  if (res.status !== 200 || !Array.isArray(res.data)) {
    grid.innerHTML = '';
    if (err) {
      err.textContent = (res.data && res.data.error) ? res.data.error : 'No se pudieron cargar las organizaciones.';
      err.classList.remove('hidden');
    }
    return;
  }
  orgData = res.data;
  orgZona = 'Todas';
  renderOrgPublico();
}

// renderOrgPublico: calcula indicadores, filtros por zona y tarjetas de impacto.
function renderOrgPublico() {
  const grid = document.getElementById('orgCards');
  if (!grid) return;
  const totalSol = orgData.reduce((a, o) => a + (Number(o.Solicitudes) || 0), 0);
  const totalAli = orgData.reduce((a, o) => a + (Number(o.AlimentosRecibidos) || 0), 0);
  const zonas = [...new Set(orgData.map(o => o.Zona).filter(Boolean))];
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('okOrg', orgData.length);
  set('okZonas', zonas.length);
  set('okSol', totalSol);
  set('okAli', totalAli.toLocaleString('es-MX'));

  const chips = document.getElementById('orgZonas');
  if (chips) {
    chips.innerHTML = '';
    ['Todas', ...zonas].forEach(z => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'org-chip' + (z === orgZona ? ' active' : '');
      b.textContent = z;
      b.addEventListener('click', () => { orgZona = z; renderOrgPublico(); });
      chips.appendChild(b);
    });
  }

  const list = orgZona === 'Todas' ? orgData : orgData.filter(o => o.Zona === orgZona);
  const max = Math.max(1, ...list.map(o => Number(o.AlimentosRecibidos) || 0));
  const empty = document.getElementById('orgEmpty');
  grid.innerHTML = '';
  if (!list.length) {
    if (empty) {
      empty.textContent = orgData.length ? 'No hay organizaciones en esta zona.' : 'No hay organizaciones registradas todavía.';
      empty.classList.remove('hidden');
    }
    return;
  }
  if (empty) empty.classList.add('hidden');

  list.forEach(o => {
    const ali = Number(o.AlimentosRecibidos) || 0;
    const pct = Math.round((ali / max) * 100);
    const card = document.createElement('article');
    card.className = 'org-card';
    card.innerHTML = `
      <img class="org-cover" src="${fotoPortal(o.Nombre, 'organizacion')}" alt="${esc(o.Nombre)}" loading="lazy"
           onerror="this.onerror=null;this.src='/img/portal/organizaciones/generica.svg'">
      <div class="org-body">
        <div class="org-card-head">
          <div>
            <h3>${esc(o.Nombre)}</h3>
            <span class="badge ok">${esc(o.Zona || 'Sin zona')}</span>
          </div>
        </div>
        <div class="org-metrics">
          <div><strong>${Number(o.Solicitudes) || 0}</strong><span>Solicitudes</span></div>
          <div><strong>${ali.toLocaleString('es-MX')}</strong><span>Alimentos</span></div>
        </div>
        <div class="org-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
        <p class="org-last">${o.UltimaEntrega ? 'Última entrega: ' + esc(fmtFecha(o.UltimaEntrega)) : 'Sin entregas registradas'}</p>
      </div>`;
    grid.appendChild(card);
  });
}

// ---------- Ventana publica: donantes ----------
// loadDonantesPublico: consulta el directorio y pinta las empresas donantes.
let donData = [];

async function loadDonantesPublico() {
  const grid = document.getElementById('donCards');
  if (!grid) return;
  const cta = document.getElementById('donCta');
  if (cta) cta.classList.toggle('hidden', !!token);
  const err = document.getElementById('donError');
  if (err) { err.classList.add('hidden'); err.textContent = ''; }
  grid.innerHTML = '<p class="msg">Cargando donantes…</p>';
  const res = await api('/api/donantes/publico');
  if (res.status !== 200 || !Array.isArray(res.data)) {
    grid.innerHTML = '';
    if (err) {
      err.textContent = (res.data && res.data.error) ? res.data.error : 'No se pudieron cargar los donantes.';
      err.classList.remove('hidden');
    }
    return;
  }
  donData = res.data;
  renderDonantesPublico();
}

// renderDonantesPublico: indicadores y tarjetas con el impacto de cada donante.
function renderDonantesPublico() {
  const grid = document.getElementById('donCards');
  if (!grid) return;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const totalLotes = donData.reduce((a, d) => a + (Number(d.Lotes) || 0), 0);
  const totalAli = donData.reduce((a, d) => a + (Number(d.Donado) || 0), 0);
  const totalDist = donData.reduce((a, d) => a + (Number(d.Distribuido) || 0), 0);
  set('dkDon', donData.length);
  set('dkLotes', totalLotes);
  set('dkAli', totalAli.toLocaleString('es-MX'));
  set('dkDist', totalDist.toLocaleString('es-MX'));

  const empty = document.getElementById('donEmpty');
  grid.innerHTML = '';
  if (!donData.length) {
    if (empty) empty.classList.remove('hidden');
    return;
  }
  if (empty) empty.classList.add('hidden');

  const max = Math.max(1, ...donData.map(d => Number(d.Donado) || 0));
  donData.forEach(d => {
    const donado = Number(d.Donado) || 0;
    const dist = Number(d.Distribuido) || 0;
    const lotes = Number(d.Lotes) || 0;
    const orgs = Number(d.Organizaciones) || 0;
    const pct = Math.round((donado / max) * 100);
    const card = document.createElement('article');
    card.className = 'org-card';
    card.innerHTML = `
      <img class="org-cover" src="${fotoPortal(d.Nombre, 'donante')}" alt="${esc(d.Nombre)}" loading="lazy"
           onerror="this.onerror=null;this.src='/img/portal/donantes/generica.svg'">
      <div class="org-body">
        <div class="org-card-head">
          <div>
            <h3>${esc(d.Nombre)}</h3>
            <span class="badge ok">Donante</span>
          </div>
        </div>
        <div class="org-metrics">
          <div><strong>${donado.toLocaleString('es-MX')}</strong><span>Donado</span></div>
          <div><strong>${dist.toLocaleString('es-MX')}</strong><span>Distribuido</span></div>
        </div>
        <div class="org-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
        <p class="org-last">${d.Alimentos ? 'Alimentos: ' + esc(d.Alimentos) : 'Sin lotes registrados'} · ${lotes} ${lotes === 1 ? 'lote' : 'lotes'} · ${orgs} ${orgs === 1 ? 'organización' : 'organizaciones'}</p>
      </div>`;
    grid.appendChild(card);
  });
}

// Iconos por alimento para la vitrina del almacen.
const FOOD_ICONS = { arroz: '🍚', frijol: '🫘', leche: '🥛', pan: '🍞', atun: '🐟', manzana: '🍎', verdura: '🥦', fruta: '🍇' };
function foodIcon(nombre) {
  const k = String(nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const key of Object.keys(FOOD_ICONS)) if (k.includes(key)) return FOOD_ICONS[key];
  return '📦';
}

// loadAlmacenPublico: pinta el catalogo de alimentos registrados.
async function loadAlmacenPublico() {
  const grid = document.getElementById('almacenGrid');
  if (!grid) return;
  grid.innerHTML = '<p class="msg">Cargando catálogo…</p>';
  const res = await api('/api/alimentos');
  const list = Array.isArray(res.data) ? res.data : [];
  grid.innerHTML = '';
  list.forEach(a => {
    const div = document.createElement('div');
    div.className = 'food-card';
    div.innerHTML = `<div class="ico">${foodIcon(a.Nombre)}</div><h3>${esc(a.Nombre)}</h3><p>Unidad: ${esc(a.Unidad || '—')}</p>`;
    grid.appendChild(div);
  });
}

// ---------- Portal de la organizacion ----------
// loadPortalOrganizacion: trae la organizacion, sus indicadores y sus solicitudes.
let poCatalogo = [];

async function loadPortalOrganizacion() {
  const res = await api('/api/portal-organizacion/mi-panel');
  const msg = document.getElementById('poMsg');
  if (res.status !== 200) {
    if (msg) msg.textContent = res.data.error || 'No se pudo cargar el portal de la organización';
    return;
  }
  if (!poCatalogo.length) await loadCatalogoOrganizacion();
  renderPortalOrganizacion(res.data);
  if (!document.querySelector('#poRenglones .po-line')) addRenglonOrg();
}

// loadCatalogoOrganizacion: alimentos disponibles para los renglones.
async function loadCatalogoOrganizacion() {
  const res = await api('/api/portal-organizacion/catalogo');
  poCatalogo = Array.isArray(res.data) ? res.data : [];
}

// addRenglonOrg: agrega un renglón alimento + cantidad al formulario.
// Si se indica selectedId se respeta; si no, elige el primer alimento libre.
function addRenglonOrg(selectedId) {
  const cont = document.getElementById('poRenglones');
  if (!cont) return;
  const usados = [...cont.querySelectorAll('.po-alimento')].map(s => s.value);
  const libre = poCatalogo.find(a => !usados.includes(String(a.IdAlimento)));
  const elegido = selectedId ? String(selectedId) : (libre ? String(libre.IdAlimento) : '');

  const row = document.createElement('div');
  row.className = 'po-line';
  row.innerHTML = `
    <select class="po-alimento" aria-label="Alimento">
      ${poCatalogo.map(a => `<option value="${a.IdAlimento}"${String(a.IdAlimento) === elegido ? ' selected' : ''}>${esc(a.Nombre)} (${esc(a.Unidad || '—')})</option>`).join('')}
    </select>
    <input class="po-cant" type="number" min="1" step="1" placeholder="Cantidad" aria-label="Cantidad">
    <button type="button" class="po-del" title="Quitar renglón" aria-label="Quitar renglón" onclick="this.parentElement.remove()">×</button>`;
  cont.appendChild(row);
}

// enviarSolicitudOrg: valida los renglones y registra la solicitud en el backend.
async function enviarSolicitudOrg() {
  const msg = document.getElementById('poMsg');
  msg.textContent = '';
  const rows = [...document.querySelectorAll('#poRenglones .po-line')];
  if (!rows.length) { msg.textContent = 'Agrega al menos un renglón'; return; }

  const detalles = [];
  for (const row of rows) {
    const idAlimento = parseInt(row.querySelector('.po-alimento').value, 10);
    const cantidad = parseInt(row.querySelector('.po-cant').value, 10);
    if (!idAlimento) { msg.textContent = 'Selecciona un alimento en cada renglón'; return; }
    if (!Number.isInteger(cantidad) || cantidad <= 0) { msg.textContent = 'Cada cantidad debe ser un número mayor a cero'; return; }
    detalles.push({ idAlimento, cantidad });
  }
  if (new Set(detalles.map(d => d.idAlimento)).size !== detalles.length) {
    msg.textContent = 'No repitas el mismo alimento en la solicitud';
    return;
  }

  const res = await api('/api/portal-organizacion/solicitudes', {
    method: 'POST',
    body: JSON.stringify({ detalles })
  });
  if (res.status !== 200) {
    msg.textContent = res.data.error || 'No se pudo registrar la solicitud';
    return;
  }

  msg.textContent = 'Solicitud registrada. Folio ' + res.data.folio + '.';
  document.getElementById('poRenglones').innerHTML = '';
  await loadPortalOrganizacion();
}

// renderPortalOrganizacion: pinta indicadores e historial de folios.
function renderPortalOrganizacion(d) {
  const org = d.organizacion || {};
  const k = d.kpis || {};
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('poNombre', org.Nombre || 'Portal de la organización');
  set('poZona', org.Zona ? 'Zona ' + org.Zona : 'Sin zona');
  set('poSol', Number(k.Solicitudes) || 0);
  set('poPend', Number(k.Pendientes) || 0);
  set('poConf', Number(k.Confirmadas) || 0);
  set('poAli', (Number(k.AlimentosRecibidos) || 0).toLocaleString('es-MX'));

  const cont = document.getElementById('poSolicitudes');
  if (!cont) return;
  cont.innerHTML = '';
  const lista = Array.isArray(d.solicitudes) ? d.solicitudes : [];
  if (!lista.length) {
    cont.innerHTML = '<p class="po-empty">Aún no has capturado solicitudes.</p>';
    return;
  }

  lista.forEach(s => {
    const badge = s.Estado === 'Confirmada' ? 'ok' : (s.Estado === 'Cancelada' ? 'bad' : 'warn');
    const renglones = (s.Detalles || []).map(x =>
      `<li>${esc(x.Alimento)} <span>${Number(x.Cantidad) || 0} ${esc(x.Unidad || '')}</span></li>`
    ).join('');
    const nRenglones = Number(s.Renglones) || 0;
    const art = document.createElement('article');
    art.className = 'po-sol';
    art.innerHTML = `
      <div class="po-sol-head">
        <strong>Folio ${esc(s.Folio)}</strong>
        <span class="badge ${badge}">${esc(s.Estado)}</span>
      </div>
      <p class="po-sol-meta">${esc(fmtFecha(s.Fecha))} · ${nRenglones} ${nRenglones === 1 ? 'renglón' : 'renglones'} · ${Number(s.Unidades) || 0} unidades</p>
      <ul class="po-sol-lines">${renglones || '<li>Sin renglones registrados</li>'}</ul>`;
    cont.appendChild(art);
  });
}

// ---------- Beneficiados: trazabilidad publica + mapa interactivo ----------
// loadBeneficiados: consulta las entregas registradas (donante -> lote -> organizacion),
// organizaciones por zona y los indicadores generales.
let benData = { kpis: {}, filas: [], organizaciones: [] };
let benZona = 'Todas';
let benSelectedSalida = null;
let benMap = null;
let benMapLayer = null;

// Coordenadas referenciales (CDMX) para el almacen central, donantes y zonas.
const BANCO_HUB = { nombre: 'Banco de Alimentos (Almacén Central)', coords: [19.4326, -99.1332] };

const COORDS_DONANTES = {
  'supermercado la central': [19.3738, -99.0928],
  'panaderia el trigo': [19.4465, -99.1520],
  'granja san jose': [19.2950, -99.1040],
  'lacteos del valle': [19.4850, -99.1860]
};

const COORDS_ORGS = {
  'comedor comunitario norte': [19.4968, -99.1260],
  'asilo buen pastor': [19.5060, -99.1640],
  'albergue centro': [19.4270, -99.1545],
  'casa hogar esperanza': [19.3467, -99.1617]
};

const COORDS_ZONAS = {
  norte: [19.498, -99.138],
  centro: [19.431, -99.145],
  sur: [19.345, -99.155],
  este: [19.420, -99.075],
  oriente: [19.420, -99.075],
  oeste: [19.425, -99.210],
  poniente: [19.425, -99.210]
};

// Genera un desplazamiento pequeno y determinista por nombre para que dos registros nuevos nunca se encimen.
function offsetPorNombre(nombre) {
  let h = 0;
  const s = normalizaNombre(nombre);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000;
  const dLat = ((h % 21) - 10) * 0.0018;
  const dLng = (((Math.floor(h / 21)) % 21) - 10) * 0.0018;
  return [dLat, dLng];
}

function coordsDonante(nombre) {
  const k = normalizaNombre(nombre);
  if (COORDS_DONANTES[k]) return COORDS_DONANTES[k];
  const [dl, dg] = offsetPorNombre(nombre);
  return [19.415 + dl * 2.2, -99.145 + dg * 2.2];
}

function coordsOrganizacion(nombre, zona) {
  const k = normalizaNombre(nombre);
  if (COORDS_ORGS[k]) return COORDS_ORGS[k];
  const base = COORDS_ZONAS[normalizaNombre(zona)] || BANCO_HUB.coords;
  const [dl, dg] = offsetPorNombre(nombre);
  return [base[0] + dl, base[1] + dg];
}

function crearIconoMapa(cls, emoji) {
  const sz = cls === 'hub' ? [40, 40] : (cls === 'org-idle' ? [28, 28] : [34, 34]);
  return L.divIcon({
    className: '',
    html: `<div class="map-pin ${cls}">${emoji}</div>`,
    iconSize: sz,
    iconAnchor: [sz[0] / 2, sz[1] / 2],
    popupAnchor: [0, -(sz[1] / 2)]
  });
}

function initBenMap() {
  const cont = document.getElementById('benMap');
  if (!cont) return false;
  if (typeof L === 'undefined') {
    cont.innerHTML = '<p class="msg" style="padding:18px;">No se pudo cargar el mapa interactivo (verifica tu conexión a internet). La trazabilidad sigue disponible abajo.</p>';
    return false;
  }
  if (!benMap) {
    benMap = L.map(cont, { scrollWheelZoom: false }).setView(BANCO_HUB.coords, 11);
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    });
    const esri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri'
    });
    osm.addTo(benMap);
    L.control.layers({ 'OpenStreetMap': osm, 'Esri Calles': esri }, null, { position: 'topright' }).addTo(benMap);
    benMapLayer = L.layerGroup().addTo(benMap);
  }
  return true;
}

function renderBenMap(filasFiltradas) {
  if (!initBenMap()) return;
  benMapLayer.clearLayers();

  const bounds = [BANCO_HUB.coords];
  const entregasPorOrg = {};
  const entregasPorDon = {};
  filasFiltradas.forEach(f => {
    (entregasPorOrg[f.Organizacion] = entregasPorOrg[f.Organizacion] || []).push(f);
    (entregasPorDon[f.Donante] = entregasPorDon[f.Donante] || []).push(f);
  });

  // 1) Hub central: Banco de Alimentos
  const totalEnt = filasFiltradas.reduce((a, f) => a + (Number(f.Cantidad) || 0), 0);
  L.marker(BANCO_HUB.coords, { icon: crearIconoMapa('hub', '🏛️'), zIndexOffset: 300 })
    .bindPopup(`<strong>${esc(BANCO_HUB.nombre)}</strong><br>Centro de acopio y distribución FEFO<br><small>${filasFiltradas.length} entrega(s) visibles · ${totalEnt.toLocaleString('es-MX')} unidades</small>`)
    .addTo(benMapLayer);

  // 2) Rutas de trazabilidad (Donante -> Banco -> Organizacion)
  let focusBounds = null;
  let focusPopup = null;
  filasFiltradas.forEach(f => {
    const pDon = coordsDonante(f.Donante);
    const pOrg = coordsOrganizacion(f.Organizacion, f.Zona);
    const isSel = benSelectedSalida !== null && Number(f.IdSalida) === Number(benSelectedSalida);

    const tip = `Folio ${esc(f.Folio)} · ${esc(f.Alimento)} (${Number(f.Cantidad) || 0} ${esc(f.Unidad || '')}) · ${esc(f.Donante)} → ${esc(f.Organizacion)}`;

    const l1 = L.polyline([pDon, BANCO_HUB.coords], {
      color: isSel ? '#f59e0b' : '#16a34a',
      weight: isSel ? 5 : 3,
      opacity: isSel ? 0.95 : 0.65,
      dashArray: isSel ? null : '6, 6'
    }).bindTooltip(tip, { sticky: true }).addTo(benMapLayer);

    const l2 = L.polyline([BANCO_HUB.coords, pOrg], {
      color: isSel ? '#f59e0b' : '#2563eb',
      weight: isSel ? 5 : 3.5,
      opacity: isSel ? 0.95 : 0.78
    }).bindTooltip(tip, { sticky: true }).addTo(benMapLayer);

    const popupHtml = `
      <strong>Folio ${esc(f.Folio)}</strong> · Lote ${esc(f.IdLote)}<br>
      <b>Origen:</b> ${esc(f.Donante)}<br>
      <b>Alimento:</b> ${Number(f.Cantidad) || 0} ${esc(f.Unidad || '')} de ${esc(f.Alimento)}<br>
      <b>Destino:</b> ${esc(f.Organizacion)} (Zona ${esc(f.Zona || '—')})<br>
      <small>Entregado el ${esc(fmtFecha(f.Fecha))}</small>`;
    l1.bindPopup(popupHtml);
    l2.bindPopup(popupHtml);

    if (isSel) {
      focusBounds = L.latLngBounds([pDon, BANCO_HUB.coords, pOrg]);
      focusPopup = { coords: pOrg, html: popupHtml };
    }
  });

  // 3) Marcadores de donantes con entregas visibles
  Object.entries(entregasPorDon).forEach(([nombre, lista]) => {
    const p = coordsDonante(nombre);
    bounds.push(p);
    const total = lista.reduce((a, x) => a + (Number(x.Cantidad) || 0), 0);
    const alims = [...new Set(lista.map(x => x.Alimento))].join(', ');
    L.marker(p, { icon: crearIconoMapa('don', '🚚'), zIndexOffset: 150 })
      .bindPopup(`<strong>${esc(nombre)}</strong><br><span style="color:#16a34a;font-weight:600;">Donante de origen</span><br>Aportó ${total.toLocaleString('es-MX')} unidades (${esc(alims)})`)
      .addTo(benMapLayer);
  });

  // 4) Marcadores de organizaciones (con entregas y registradas por zona)
  const q = String((document.getElementById('benBuscar') || {}).value || '').trim().toLowerCase();
  const orgsMapa = (benData.organizaciones || []).filter(o => {
    const okZona = benZona === 'Todas' || o.Zona === benZona;
    const okQ = !q || normalizaNombre(o.Nombre).includes(normalizaNombre(q)) || !!entregasPorOrg[o.Nombre];
    return okZona && okQ;
  });

  const orgsYaPintadas = new Set();
  orgsMapa.forEach(o => {
    orgsYaPintadas.add(o.Nombre);
    const lista = entregasPorOrg[o.Nombre] || [];
    const tieneEntregas = lista.length > 0;
    const p = coordsOrganizacion(o.Nombre, o.Zona);
    bounds.push(p);
    const total = lista.reduce((a, x) => a + (Number(x.Cantidad) || 0), 0);
    const detalle = tieneEntregas
      ? `<b>${total.toLocaleString('es-MX')} unidades</b> recibidas en ${lista.length} entrega(s)<br><small>Folios: ${lista.map(x => esc(x.Folio)).join(', ')}</small>`
      : '<small>Registrada en el banco (sin entregas en este filtro)</small>';
    L.marker(p, { icon: crearIconoMapa(tieneEntregas ? 'org' : 'org-idle', '🏠'), zIndexOffset: tieneEntregas ? 200 : 50 })
      .bindPopup(`<strong>${esc(o.Nombre)}</strong><br>Zona ${esc(o.Zona || '—')}<br>${detalle}`)
      .addTo(benMapLayer);
  });

  // Asegurar que cualquier organizacion en filas que no estuviera en orgsMapa tambien se pinte
  Object.entries(entregasPorOrg).forEach(([nombre, lista]) => {
    if (orgsYaPintadas.has(nombre)) return;
    const zona = lista[0].Zona;
    const p = coordsOrganizacion(nombre, zona);
    bounds.push(p);
    const total = lista.reduce((a, x) => a + (Number(x.Cantidad) || 0), 0);
    L.marker(p, { icon: crearIconoMapa('org', '🏠'), zIndexOffset: 200 })
      .bindPopup(`<strong>${esc(nombre)}</strong><br>Zona ${esc(zona || '—')}<br><b>${total.toLocaleString('es-MX')} unidades</b> recibidas`)
      .addTo(benMapLayer);
  });

  setTimeout(() => {
    if (!benMap) return;
    benMap.invalidateSize();
    if (focusBounds) {
      benMap.fitBounds(focusBounds, { padding: [46, 46], maxZoom: 13 });
      if (focusPopup) {
        L.popup({ offset: [0, -16] }).setLatLng(focusPopup.coords).setContent(focusPopup.html).openOn(benMap);
      }
    } else if (bounds.length > 1) {
      benMap.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 13 });
    } else {
      benMap.setView(BANCO_HUB.coords, 11);
    }
  }, 60);
}

function verEntregaEnMapa(idSalida) {
  benSelectedSalida = Number(idSalida);
  renderBeneficiados();
  document.getElementById('benMap')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetBenMap() {
  benSelectedSalida = null;
  renderBeneficiados();
}

async function loadBeneficiados() {
  const list = document.getElementById('benList');
  if (!list) return;
  list.innerHTML = '<p class="msg">Cargando trazabilidad…</p>';
  const err = document.getElementById('benError');
  if (err) { err.classList.add('hidden'); err.textContent = ''; }
  const res = await api('/api/beneficiados');
  if (res.status !== 200 || !res.data || !Array.isArray(res.data.filas)) {
    list.innerHTML = '';
    if (err) {
      err.textContent = (res.data && res.data.error) ? res.data.error : 'No se pudo cargar la trazabilidad.';
      err.classList.remove('hidden');
    }
    return;
  }
  benData = res.data;
  benZona = 'Todas';
  benSelectedSalida = null;
  const buscar = document.getElementById('benBuscar');
  if (buscar) buscar.value = '';
  renderBeneficiados();
}

// renderBeneficiados: aplica filtros de zona y texto, actualiza el mapa y dibuja la cadena de cada entrega.
function renderBeneficiados() {
  const list = document.getElementById('benList');
  if (!list) return;
  const k = benData.kpis || {};
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('bkAli', (Number(k.AlimentosEntregados) || 0).toLocaleString('es-MX'));
  set('bkOrg', Number(k.Organizaciones) || 0);
  set('bkDon', Number(k.Donantes) || 0);
  set('bkLot', Number(k.Lotes) || 0);

  const zonas = [...new Set([
    ...(benData.organizaciones || []).map(o => o.Zona),
    ...(benData.filas || []).map(f => f.Zona)
  ].filter(Boolean))];
  const chips = document.getElementById('benZonas');
  if (chips) {
    chips.innerHTML = '';
    ['Todas', ...zonas].forEach(z => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'org-chip' + (z === benZona ? ' active' : '');
      b.textContent = z;
      b.addEventListener('click', () => { benZona = z; benSelectedSalida = null; renderBeneficiados(); });
      chips.appendChild(b);
    });
  }

  const q = String((document.getElementById('benBuscar') || {}).value || '').trim().toLowerCase();
  const filas = (benData.filas || []).filter(f => {
    const okZona = benZona === 'Todas' || f.Zona === benZona;
    const texto = [f.Donante, f.Alimento, f.Organizacion].join(' ').toLowerCase();
    return okZona && (!q || texto.includes(q));
  });

  renderBenMap(filas);

  const empty = document.getElementById('benEmpty');
  list.innerHTML = '';
  if (!filas.length) {
    if (empty) {
      empty.textContent = benData.filas.length ? 'No hay entregas que coincidan con el filtro.' : 'Aún no hay entregas registradas.';
      empty.classList.remove('hidden');
    }
    return;
  }
  if (empty) empty.classList.add('hidden');

  filas.forEach(f => {
    const isSel = benSelectedSalida !== null && Number(f.IdSalida) === Number(benSelectedSalida);
    const card = document.createElement('article');
    card.className = 'trace-card' + (isSel ? ' selected' : '');
    card.innerHTML = `
      <div class="trace-head">
        <strong>Entrega trazable</strong>
        <span class="folio">Folio ${esc(f.Folio)}</span>
      </div>
      <div class="trace-chain">
        <div class="trace-node">
          <small>Donante de origen</small>
          <strong>${esc(f.Donante)}</strong>
        </div>
        <div class="trace-arrow" aria-hidden="true">→</div>
        <div class="trace-node">
          <small>Lote ${esc(f.IdLote)}</small>
          <strong>${esc(f.Alimento)}</strong>
          <span>${esc(f.Unidad || '—')}</span>
        </div>
        <div class="trace-arrow" aria-hidden="true">→</div>
        <div class="trace-node">
          <small>Organización beneficiaria</small>
          <strong>${esc(f.Organizacion)}</strong>
          <span>Zona ${esc(f.Zona || '—')}</span>
        </div>
      </div>
      <div class="trace-meta">
        <div class="trace-meta-tags">
          <span>${Number(f.Cantidad) || 0} ${esc(f.Unidad || 'unidades')} entregadas</span>
          <span>${esc(fmtFecha(f.Fecha))}</span>
        </div>
        <button type="button" class="trace-map-btn" onclick="verEntregaEnMapa(${Number(f.IdSalida)})">📍 Ver ruta en mapa</button>
      </div>`;
    list.appendChild(card);
  });
}

// ---------- Inicio: impacto y donantes en vivo desde SQL Server ----------
async function loadInicio() {
  const [resImp, resDon] = await Promise.all([
    api('/api/reportes/inicio'),
    api('/api/donantes/publico')
  ]);

  if (resImp.status === 200 && resImp.data) {
    const k = resImp.data;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('impDonantes', (Number(k.Donantes) || 0).toLocaleString('es-MX'));
    set('impRescatados', (Number(k.AlimentosRescatados) || 0).toLocaleString('es-MX'));
    set('impOrgs', (Number(k.Organizaciones) || 0).toLocaleString('es-MX'));
    set('impEntregados', (Number(k.AlimentosEntregados) || 0).toLocaleString('es-MX'));
  }

  const cont = document.getElementById('homeDonors');
  if (cont && resDon.status === 200 && Array.isArray(resDon.data)) {
    cont.innerHTML = '';
    resDon.data.slice(0, 4).forEach(d => {
      const card = document.createElement('div');
      card.className = 'donor';
      const alimentos = d.Alimentos ? 'Donante de ' + d.Alimentos.toLowerCase() + '.' : 'Aliado del banco de alimentos.';
      card.innerHTML = `
        <img src="${fotoPortal(d.Nombre, 'donante')}" alt="${esc(d.Nombre)}" loading="lazy"
             style="width:100%;height:110px;object-fit:cover;border-radius:8px;margin-bottom:10px;"
             onerror="this.onerror=null;this.src='/img/portal/donantes/generica.svg'">
        <h3>${esc(d.Nombre)}</h3>
        <p>${esc(alimentos)}</p>`;
      cont.appendChild(card);
    });
  }
}

function initApp() {
  loadInicio();
  restoreSession();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
