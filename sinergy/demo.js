// Demo de Sinergy Esthetic: chat con el asistente (flujo n8n «demo-sinergy») y, al lado, lo que ve el centro.
// La agenda es de EJEMPLO y sale de motor.js, el mismo archivo que usa el flujo: lo que se ve aquí es lo que mira el asistente.
// Las citas que apunta el asistente, los avisos y el chat se guardan en este navegador (localStorage, uno por ?d=) y viajan
// con cada mensaje. Los mensajes automáticos se calculan aquí con la agenda, sin IA. No hay calendario externo.
(function () {
  'use strict';
  var URL_CHAT = 'https://paneln8n.seekialabs.com/webhook/demo-sinergy';
  var RESENA = 'https://search.google.com/local/writereview?placeid=ChIJRR0cPN2epBIRg6X6yONCEHU';
  var M = window.MOTOR;
  var $ = function (s) { return document.querySelector(s); };
  var hilo = $('#hilo'), barra = $('#barra'), texto = $('#texto'), resp = $('#respuestas');
  var slug = (new URLSearchParams(location.search).get('d') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  // Prueba con la ficha real de SaDPe (16 dic): ?ficha=<clave>. La clienta y su móvil están fijos en el servidor; la página solo manda la clave.
  var FICHA = (new URLSearchParams(location.search).get('ficha') || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 40);
  var CLAVE = 'sinergy-demo:' + (slug || 'directo') + (FICHA ? ':ficha' : '');
  // La pestaña de mensajes automáticos solo con ?extras=1: SaDPe ya manda recordatorios por su cuenta, se enseña en la llamada si hace falta.
  var EXTRAS = new URLSearchParams(location.search).get('extras') === '1';
  if (!EXTRAS) { $('[data-tab=auto]').remove(); $('#tab-auto').remove(); }
  var TXT_FICHA = 'Prueba conectada a tu SaDPe. Escribes como la clienta que nos diste, desde su móvil. El asistente ve su ficha real y los huecos reales de vuestra agenda, con quién está libre a cada hora. Solo lee: lo que reserve aquí no se guarda en SaDPe.';
  // Con la ficha real la agenda es la de SaDPe (18 dic): fuera los textos y las citas de ejemplo.
  if (FICHA) {
    var cn = document.querySelector('.cab__nota');
    if (cn) cn.textContent = 'Con vuestro protocolo de atención, vuestra tarifa y vuestra agenda real de SaDPe, que el asistente consulta en cada mensaje sin tocarla. No se envía nada a nadie.';
    var ex = document.querySelector('#tab-agenda .explica');
    if (ex) ex.textContent = 'El asistente mira los huecos en vuestro SaDPe en el momento, por persona. Aquí solo se ven las citas que ha dejado en esta prueba, que no se guardan en SaDPe.';
  }
  if (FICHA) {
    ['hola', 'cuando tengo mi proxima cita', 'quiero lo mismo que la ultima vez', 'que me hice la ultima vez', 'con quien me lo hice']
      .forEach(function (t, i) { var b = document.querySelectorAll('[data-idea]')[i]; if (b) b.textContent = t; });
    var n0 = document.querySelector('#hilo .nota'); if (n0) n0.remove();
  }
  var nuevoSid = function () { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  var S = { sid: nuevoSid(), precios: true, citas: [], avisos: [], hilo: [], contexto: '', botones: null, confirmar: null, ocupado: false, dia: null, foco: null };
  var SALA = {}; M.SALAS.forEach(function (s) { SALA[s[0]] = s[1]; });
  var EN = { laser: 'en la sala de láser', facial: 'en la cabina facial', cuerpo: 'en la cabina corporal', unas: 'en uñas, cera y pestañas' };

  var hora = function () { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  var espera = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var movil = function () { return innerWidth < 980; };
  var n1 = function (s) { return String(s).split(' ')[0]; };
  var minus = function (s) { return s.charAt(0).toLowerCase() + s.slice(1); };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  // Texto con enlaces pulsables, sin innerHTML: lo que escribe cualquiera nunca se interpreta como HTML.
  function conEnlaces(nodo, txt) {
    String(txt).split(/(https?:\/\/[^\s]+)/g).forEach(function (t, i) {
      if (i % 2) { var a = el('a', null, t); a.href = t; a.target = '_blank'; a.rel = 'noopener'; nodo.appendChild(a); }
      else if (t) nodo.appendChild(document.createTextNode(t));
    });
  }

  // ---------- guardar la visita ----------
  function guardar() {
    try {
      localStorage.setItem(CLAVE, JSON.stringify({ v: 4, sid: S.sid, precios: S.precios, citas: S.citas, avisos: S.avisos.slice(0, 40),
        hilo: S.hilo.slice(-160), contexto: S.contexto, botones: S.botones, confirmar: S.confirmar }));
    } catch (e) { /* modo privado o sin espacio: la demo sigue, solo que no se guarda */ }
  }
  function recuperar() {
    try {
      var g = JSON.parse(localStorage.getItem(CLAVE) || 'null');
      if (!g || g.v !== 4) return false;  // v4 (18 dic): la visita de antes de la agenda real de SaDPe no se recupera
      S.sid = g.sid || S.sid; S.precios = g.precios !== false; S.citas = g.citas || []; S.avisos = g.avisos || []; S.hilo = g.hilo || [];
      S.contexto = g.contexto || ''; S.botones = g.botones || null; S.confirmar = g.confirmar || null;
      return true;
    } catch (e) { return false; }
  }

  // ---------- chat ----------
  function pintarBurbuja(x) {
    if (x.k === 'nota') { hilo.appendChild(el('div', 'nota' + (x.c ? ' ' + x.c : ''), x.t)); return; }
    var b = el('div', 'burb burb--' + x.k);
    if (x.e) b.appendChild(el('span', 'etq', x.e));
    conEnlaces(b, x.t);
    b.appendChild(el('time', null, x.h || ''));
    hilo.appendChild(b);
  }
  function cartelFicha() {
    if (!FICHA || hilo.querySelector('.nota--ficha')) return;
    hilo.insertBefore(el('div', 'nota nota--cita nota--ficha', TXT_FICHA), hilo.firstChild);
  }
  function apunta(x) { S.hilo.push(x); pintarBurbuja(x); hilo.scrollTop = hilo.scrollHeight; guardar(); }
  function burbuja(quien, txt, etq) { apunta({ k: quien, t: txt, h: hora(), e: etq || '' }); }
  function nota(txt, cls) { apunta({ k: 'nota', t: txt, c: cls || '' }); }
  function escribiendo(on) {
    var e = hilo.querySelector('.escribe');
    $('#estado').textContent = on ? 'escribiendo…' : 'en línea';
    if (on && !e) { e = el('div', 'escribe'); e.innerHTML = '<i></i><i></i><i></i>'; hilo.appendChild(e); hilo.scrollTop = hilo.scrollHeight; }
    if (!on && e) e.remove();
  }
  function botones(lista) {
    S.botones = lista && lista.length ? lista : null;
    resp.innerHTML = '';
    (S.botones || []).forEach(function (t) { var b = el('button', null, t); b.type = 'button'; b.addEventListener('click', function () { enviar(t); }); resp.appendChild(b); });
    resp.hidden = !S.botones;
  }
  function llamar(cuerpo) {
    var ctl = 'AbortController' in window ? new AbortController() : null;
    var corte = ctl ? setTimeout(function () { ctl.abort(); }, 90000) : 0;
    return fetch(URL_CHAT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(corte); if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }
  // Primero las citas de esta conversación (las únicas que puede cambiar o anular), luego las demás. El flujo acepta 10.
  function citasParaEnviar() {
    var vivas = S.citas.filter(function (c) { return !c.anulada; });
    var mias = vivas.filter(function (c) { return c.mia; }), otras = vivas.filter(function (c) { return !c.mia; });
    return mias.concat(otras.slice(-Math.max(0, 10 - mias.length))).slice(0, 10).map(function (c) {
      return { id: c.id, fecha: c.fecha, hora: c.hora, dur: c.dur, sala: c.sala, servicio: c.servicio, nombre: c.nombre, mia: !!c.mia };
    });
  }

  async function enviar(txt) {
    txt = String(txt || '').trim();
    if (S.ocupado || !txt) return;
    S.ocupado = true; barra.classList.add('ocupada');
    var confirma = S.confirmar && /^confirm/i.test(txt) ? S.confirmar : null;
    botones(null);
    burbuja('mia', txt);
    await espera(300);
    escribiendo(true);
    var cuerpo = { sessionId: S.sid, texto: txt, d: slug, precios: S.precios, citas: citasParaEnviar() };
    if (FICHA) cuerpo.ficha = FICHA;
    if (S.contexto) cuerpo.contexto = S.contexto;
    try {
      var r = await llamar(cuerpo);
      S.contexto = ''; S.confirmar = null;
      var ms = r.mensajes || [];
      for (var k = 0; k < ms.length; k++) {
        if (k > 0) { escribiendo(true); await espera(Math.min(1500, 400 + ms[k].length * 8)); }
        escribiendo(false); burbuja('suya', ms[k]);
      }
      escribiendo(false);
      if (confirma) confirmar(confirma);
      if (r.cita) aplicarCita(r.cita);
      if (r.citas_extra) r.citas_extra.forEach(aplicarCita);
      if (r.aviso) nuevoAviso(r.aviso, true);
      guardar();
    } catch (e) {
      escribiendo(false);
      nota('No ha llegado la respuesta. Vuelve a enviarlo.');
      if (!texto.value) texto.value = txt;
    }
    S.ocupado = false; barra.classList.remove('ocupada');
    if (matchMedia('(hover: hover)').matches) texto.focus({ preventScroll: true });
  }

  function refrescar() { pintarDias(); pintarAgenda(); pintarAuto(); pintarAvisos(); guardar(); }
  function confirmar(id) {
    var c = S.citas.find(function (x) { return x.id === id; });
    if (!c) return;
    c.confirmada = true;
    nota('En la agenda: la cita de ' + n1(c.nombre) + ' del ' + M.largo(c.fecha) + ' a las ' + c.hora + ' queda confirmada.', 'nota--cita');
    S.dia = c.fecha; S.foco = c.id; pestana('agenda'); refrescar();
  }
  function aplicarCita(c) {
    var donde = movil() ? ' Mírala en la agenda, más abajo.' : '';
    var v = S.citas.find(function (x) { return x.id === c.id; });
    if (c.tipo === 'nueva') {
      S.citas.push({ id: c.id, fecha: c.fecha, hora: c.hora, dur: c.dur, sala: c.sala, servicio: c.servicio, nombre: c.nombre, mia: true });
      nota('En la agenda: ' + c.servicio + ', ' + c.largo + ' a las ' + c.hora + ', ' + SALA[c.sala] + '.' + donde, 'nota--cita');
      nuevoAviso({ tipo: 'nueva', resumen: c.nombre + ' ha reservado ' + c.servicio + ' el ' + c.largo + ' a las ' + c.hora + ', ' + EN[c.sala] + '.' }, false);
    } else if (c.tipo === 'cambio') {
      if (v) { v.fecha = c.fecha; v.hora = c.hora; v.origen = 'asistente'; v.confirmada = true; }
      nota('En la agenda: cita movida al ' + c.largo + ' a las ' + c.hora + '. El hueco de antes queda libre.' + donde, 'nota--cita');
      nuevoAviso({ tipo: 'cambio', resumen: c.nombre + ' ha cambiado ' + c.servicio + (c.antes ? ' del ' + c.antes.largo + ' a las ' + c.antes.hora : '') + ' al ' + c.largo + ' a las ' + c.hora + '.' }, false);
    } else if (c.tipo === 'anulada') {
      // Una cita de ejemplo anulada se queda marcada para que no vuelva a salir en la agenda.
      if (v && v.origen === 'ejemplo') v.anulada = true;
      else S.citas = S.citas.filter(function (x) { return x.id !== c.id; });
      nota('En la agenda: cita del ' + c.largo + ' a las ' + c.hora + ' anulada. El hueco queda libre otra vez.', 'nota--cita');
      nuevoAviso({ tipo: 'anulada', resumen: c.nombre + ' ha anulado ' + c.servicio + ' del ' + c.largo + ' a las ' + c.hora + '. El hueco ya está libre en la agenda.' }, false);
    }
    S.dia = c.fecha; S.foco = c.tipo === 'anulada' ? null : c.id;
    pestana('agenda'); refrescar();
  }

  barra.addEventListener('submit', function (e) { e.preventDefault(); var t = texto.value.trim(); if (!t) return; texto.value = ''; enviar(t); });
  document.querySelectorAll('[data-idea]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (S.ocupado) return;
      if (movil()) $('.movil').scrollIntoView({ behavior: 'smooth', block: 'start' });
      enviar(b.textContent);
    });
  });
  function nuevaConversacion() {
    S.sid = nuevoSid(); S.contexto = ''; S.confirmar = null; botones(null);
    S.citas.forEach(function (c) { c.mia = false; });
    S.hilo = []; hilo.innerHTML = '';
    cartelFicha();
  }
  $('#reiniciar').addEventListener('click', function () {
    if (S.ocupado) return;
    nuevaConversacion();
    nota(FICHA ? 'Conversación nueva. Sigues escribiendo como la clienta de la prueba. Las citas de antes siguen en la agenda.'
      : 'Conversación nueva. Escribe como si fueras otra clienta. Las citas de antes siguen en la agenda.');
    refrescar();
  });
  $('#reiniciar-demo').addEventListener('click', function () {
    try { localStorage.removeItem(CLAVE); } catch (e) { /* nada */ }
    location.reload();
  });
  document.querySelectorAll('input[name="precios"]').forEach(function (r) {
    r.checked = (r.value === 'si') === S.precios;
    r.addEventListener('change', function () {
      if (!r.checked) return;
      S.precios = r.value === 'si';
      nota(S.precios
        ? 'Ahora el asistente sigue vuestro protocolo: precio y cita en lo directo (uñas, cera, pestañas, masajes, higienes...), y en lo de valoración, sin precio y solo la cita de información.'
        : 'Ahora el asistente no da precios. Explica el tratamiento y lo que dura, ofrece hora, y el precio lo confirma recepción.');
    });
  });

  // ---------- pestañas ----------
  document.querySelectorAll('[data-tab]').forEach(function (t) { t.addEventListener('click', function () { pestana(t.dataset.tab); }); });
  function pestana(id) {
    document.querySelectorAll('[data-tab]').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.tab === id)); });
    ['agenda', 'auto', 'avisos'].forEach(function (x) { var t = $('#tab-' + x); if (t) t.hidden = x !== id; });
  }

  // ---------- agenda de ejemplo ----------
  function semana() { return M.dias(M.ahoraMadrid(), 7); }
  function primerDia() {
    var a = M.ahoraMadrid(), ds = semana();
    var hoy = ds[0], cierre = hoy.tramos.length ? hoy.tramos[hoy.tramos.length - 1][1] : 0;
    if (hoy.abierto && a.min < cierre - 60) return hoy.fecha;
    var sig = ds.find(function (d) { return !d.hoy && d.abierto; });
    return (sig || hoy).fecha;
  }
  function delAsistente(f) { return S.citas.filter(function (x) { return x.fecha === f && !x.anulada && x.origen !== 'ejemplo'; }).length; }
  function pintarDias() {
    var c = $('#dias'); c.innerHTML = '';
    semana().forEach(function (d) {
      var b = el('button', d.abierto ? '' : 'cerrado-d'); b.type = 'button';
      b.appendChild(el('b', null, d.corto));
      var n = delAsistente(d.fecha);
      var sub = el('small', null, d.hoy ? 'hoy' : (!d.abierto ? (M.FESTIVOS[d.fecha] ? 'festivo' : 'cerrado') : ' '));
      if (n) { sub.textContent = ''; sub.appendChild(el('span', 'mias', n === 1 ? '1 por WhatsApp' : n + ' por WhatsApp')); }
      b.appendChild(sub);
      b.setAttribute('aria-pressed', String(d.fecha === S.dia));
      b.addEventListener('click', function () { S.dia = d.fecha; S.foco = null; pintarDias(); pintarAgenda(); });
      c.appendChild(b);
    });
  }
  function pintarAgenda() {
    var f = S.dia, g = $('#rejilla'); g.innerHTML = '';
    var tramos = M.tramosDe(f);
    if (!tramos.length) {
      g.style.display = 'block';
      g.appendChild(el('div', 'cerrado-dia', M.FESTIVOS[f] ? 'Cerrado por festivo, ' + M.FESTIVOS[f] + '. El asistente no da citas este día.' : 'Domingo, cerrado. El asistente no da citas este día.'));
      return;
    }
    g.style.display = '';
    var INI = Math.floor(tramos[0][0] / 60) * 60, FIN = Math.ceil(tramos[tramos.length - 1][1] / 60) * 60, K = 1.25, alto = (FIN - INI) * K;
    g.appendChild(el('div', 'col-cab', ''));
    M.SALAS.forEach(function (s) { g.appendChild(el('div', 'col-cab', s[1])); });
    var horas = el('div', 'horas'); horas.style.height = alto + 'px';
    for (var h = INI; h <= FIN; h += 60) { var sp = el('span', null, (h / 60) + ':00'); sp.style.top = ((h - INI) * K) + 'px'; horas.appendChild(sp); }
    g.appendChild(horas);
    var citas = M.citasDia(f, S.citas);
    if (FICHA) citas = citas.filter(function (c) { return c.origen === 'asistente'; });  // agenda real: sin citas de ejemplo
    M.SALAS.forEach(function (s) {
      var col = el('div', 'col'); col.style.height = alto + 'px';
      for (var h = INI; h < FIN; h += 60) { var l = el('div', 'linea-h'); l.style.top = ((h - INI) * K) + 'px'; col.appendChild(l); }
      var desde = INI;
      tramos.concat([[FIN, FIN]]).forEach(function (t) {
        if (t[0] > desde) { var z = el('div', 'cerrado'); z.style.top = ((desde - INI) * K) + 'px'; z.style.height = ((t[0] - desde) * K) + 'px'; col.appendChild(z); }
        desde = Math.max(desde, t[1]);
      });
      citas.filter(function (c) { return c.sala === s[0]; }).forEach(function (c) {
        var asis = c.origen === 'asistente', dur = c.fin - c.ini, corta = dur <= 15;
        var bl = el('div', 'cita cita--' + s[0] + (asis ? ' cita--asistente' : '') + (corta ? ' cita--corta' : ''));
        bl.style.top = ((c.ini - INI) * K + 1) + 'px';
        bl.style.height = Math.max(16, dur * K - 2) + 'px';
        bl.title = M.hhmm(c.ini) + ' a ' + M.hhmm(c.fin) + ', ' + c.nombre + ', ' + c.trat + (asis ? ', la apuntó el asistente por WhatsApp' : (c.confirmada ? ', confirmada' : ', sin confirmar'));
        if (corta) bl.appendChild(el('b', null, M.hhmm(c.ini) + ' ' + c.trat));
        else {
          bl.appendChild(el('b', null, M.hhmm(c.ini) + ' ' + c.nombre));
          bl.appendChild(el('small', null, c.trat));
          if (dur >= 45) {
            var est = el('small');
            if (asis) est.textContent = 'Por WhatsApp, con el asistente';
            else if (c.confirmada) est.appendChild(el('span', 'ok', '✓ confirmada'));
            else est.textContent = 'sin confirmar';
            bl.appendChild(est);
          }
        }
        if (c.id === S.foco) bl.classList.add('nueva');
        col.appendChild(bl);
      });
      g.appendChild(col);
    });
    var a = M.ahoraMadrid();
    if (a.fecha === f && a.min > INI && a.min < FIN) {
      var ln = el('div', 'ahora'); ln.style.top = (g.querySelector('.col').offsetTop + (a.min - INI) * K) + 'px';
      ln.appendChild(el('span', null, M.hhmm(a.min))); g.appendChild(ln);
    }
    // Dentro del marco de la agenda: a la cita nueva, o a la hora de ahora si es hoy, o al principio.
    var marco = g.parentNode, nueva = g.querySelector('.nueva'), raya = g.querySelector('.ahora'), cab = g.querySelector('.col-cab').offsetHeight;
    var y = nueva ? nueva.offsetTop + nueva.parentNode.offsetTop - cab - 40 : raya ? raya.offsetTop - cab - 60 : 0;
    var x = nueva && marco.scrollWidth > marco.clientWidth ? nueva.parentNode.offsetLeft - 52 : 0;
    marco.scrollTo({ top: Math.max(0, y), left: Math.max(0, x), behavior: nueva ? 'smooth' : 'auto' });
  }

  // ---------- mensajes automáticos (sin IA, con la agenda de ejemplo) ----------
  function bloque(titulo, regla) {
    var s = el('section', 'auto');
    var izq = el('div'); izq.appendChild(el('h3', null, titulo)); izq.appendChild(el('p', 'auto__regla', regla));
    var der = el('div', 'auto__casos');
    s.appendChild(izq); s.appendChild(der);
    $('#auto').appendChild(s);
    return der;
  }
  function caso(destino, cuando, txt, accion, lista) {
    var c = el('div', 'caso');
    c.appendChild(el('p', 'caso__cuando', cuando));
    var b = el('div', 'burb burb--auto'); b.appendChild(el('span', 'etq', 'Sinergy Esthetic')); conEnlaces(b, txt); c.appendChild(b);
    if (lista) { var bs = el('div', 'caso__botones'); lista.forEach(function (t) { bs.appendChild(el('span', null, t)); }); c.appendChild(bs); }
    if (accion) {
      var p = el('div', 'caso__pie');
      var bt = el('button', 'contestar', 'Contestar como ' + n1(accion.nombre)); bt.type = 'button';
      bt.addEventListener('click', function () { contestarComo(accion, txt, lista); });
      p.appendChild(bt); c.appendChild(p);
    }
    destino.appendChild(c);
  }
  function diaAbiertoDesde(f, paso, max) {
    for (var i = 0; i < (max || 10); i++, f = M.sumaDias(f, paso)) if (M.tramosDe(f).length) return f;
    return f;
  }
  function pintarAuto() {
    if (!EXTRAS) return;
    var a = M.ahoraMadrid(), hoy = a.fecha, man = M.sumaDias(hoy, 1);
    $('#auto').innerHTML = '';
    $('#auto').appendChild(el('p', 'auto__gusto', 'Todo esto se ajusta a vuestro gusto, los textos, las horas y qué mensajes queréis encender. Las clientas y los plazos son de ejemplo.'));

    // Recordatorio con confirmación: el próximo día abierto. Primero las citas que apuntó el asistente.
    var f1 = diaAbiertoDesde(man, 1, 10), vispera = M.sumaDias(f1, -1);
    var del1 = M.citasDia(f1, S.citas);
    var cand = del1.filter(function (c) { return c.origen === 'asistente'; }).concat(del1.filter(function (c) { return c.origen !== 'asistente' && !c.confirmada; }));
    if (cand.length > 1) { var seg = cand.slice(1).find(function (c) { return Math.abs(c.ini - cand[0].ini) >= 120; }) || cand[1]; cand = [cand[0], seg]; }
    var r = bloque('Recordatorio y confirmación', 'Sale solo la víspera a mediodía, también si ese día el centro está cerrado. Con un toque confirma o pide cambiarla, y la agenda se actualiza.');
    cand.forEach(function (c) {
      var cuando = (f1 === man ? 'mañana, ' : 'el ') + M.largo(f1);
      var t = 'Hola ' + n1(c.nombre) + '. Te recordamos tu cita en Sinergy Esthetic ' + cuando + ', a las ' + M.hhmm(c.ini) + ', para ' + minus(c.trat) + '. Nos confirmas que vienes?';
      caso(r, (vispera === hoy ? 'Sale hoy a las 12:00' : 'Sale el ' + M.largo(vispera) + ' a las 12:00') + ', cita de ' + c.nombre, t,
        { nombre: c.nombre, cita: c, contexto: 'Clienta: ' + c.nombre + '. Tiene cita el ' + M.largo(f1) + ' (' + f1 + ') a las ' + M.hhmm(c.ini) + ' para ' + c.trat + '. El centro le ha mandado el recordatorio.' },
        ['Confirmo', 'Necesito cambiarla']);
    });
    if (!cand.length) r.appendChild(el('p', 'vacio', 'No hay citas sin confirmar el próximo día abierto.'));

    // Siguiente sesión de láser, unas 5 semanas después de la última (plazo de ejemplo).
    var fl = diaAbiertoDesde(M.sumaDias(hoy, -35), -1, 7);
    var OK = ['Láser piernas enteras', 'Láser brazos completos', 'Láser espalda', 'Láser ingles brasileñas'];
    var ul = M.base(fl).filter(function (c) { return c.sala === 'laser' && OK.indexOf(c.trat) >= 0; })[0] || { nombre: 'Noelia R.', trat: 'Láser piernas enteras' };
    var zona = minus(ul.trat.replace(/^Láser /, ''));
    var sem = Math.round((Date.parse(hoy) - Date.parse(fl)) / 604800000);
    var tl = 'Hola ' + n1(ul.nombre) + '. Ya han pasado ' + sem + ' semanas desde tu sesión de láser de ' + zona + '. Es buen momento para la siguiente, así el tratamiento funciona mejor. Te busco hueco esta semana?';
    var l = bloque('Siguiente sesión de láser', 'Cuando le toca la siguiente sesión, le escribe para reservarla, sin que recepción tenga que acordarse. Las semanas entre sesiones las ponéis vosotras por zona. Aquí, 5 de ejemplo.');
    caso(l, 'Sale hoy, ' + ul.nombre + ', última sesión el ' + M.largo(fl), tl,
      { nombre: ul.nombre, contexto: 'Clienta: ' + ul.nombre + '. Su última sesión de ' + ul.trat + ' fue el ' + M.largo(fl) + '. Le toca la siguiente sesión del mismo servicio, ' + ul.trat + '.' });

    // Reseña en Google, 2 horas después de la cita.
    // Nunca después de las 21:00: si a esa hora el mensaje saldría tarde, se coge una cita anterior.
    var vino = M.citasDia(hoy, S.citas).filter(function (c) { return c.origen !== 'asistente' && a.min - c.fin >= 120 && c.fin + 120 <= 1260; }).pop();
    var fv = hoy;
    if (!vino) { fv = diaAbiertoDesde(M.sumaDias(hoy, -1), -1, 7); vino = M.base(fv).filter(function (c) { return c.sala !== 'laser' && c.fin + 120 <= 1260; }).pop(); }
    var rs = bloque('Reseña en Google', 'Dos horas después de la cita, un gracias con el enlace a vuestra ficha de Google. Si no la deja, se le recuerda una vez más a los pocos días. Salen poco a poco, nunca todas de golpe.');
    if (vino) {
      var tr = 'Hola ' + n1(vino.nombre) + '. Gracias por venir hoy a Sinergy Esthetic. Si te ha gustado, nos ayudas mucho dejando tu opinión en Google, es un minuto. ' + RESENA;
      caso(rs, (fv === hoy ? 'Sale hoy a las ' : 'Salió el ' + M.largo(fv) + ' a las ') + M.hhmm(vino.fin + 120) + ', ' + vino.nombre + ' vino a las ' + M.hhmm(vino.ini), tr,
        { nombre: vino.nombre, contexto: 'Clienta: ' + vino.nombre + '. El ' + M.largo(fv) + ' vino a ' + vino.trat + '. El centro le ha escrito para pedirle una reseña en Google.' });
    }

    // Resumen del día para recepción.
    var rz = bloque('Resumen del día para recepción', 'Cada día antes de abrir. Sin abrir la agenda, recepción sabe cómo va el día y qué chats esperan respuesta.');
    var fr = primerDia(), cs = M.citasDia(fr, S.citas), esHoy = fr === hoy;
    var sin = cs.filter(function (c) { return c.origen !== 'asistente' && !c.confirmada; }).length;
    var asis = cs.filter(function (c) { return c.origen === 'asistente'; }).length;
    var pend = S.avisos.filter(function (x) { return !DE_CITA[x.a.tipo]; }).length;
    var porSala = M.SALAS.map(function (s) { return cs.filter(function (c) { return c.sala === s[0]; }).length + ' ' + EN[s[0]]; });
    var t = 'Buenos días. ' + (esHoy ? 'Hoy' : 'El ' + M.largo(fr)) + ' tenéis ' + cs.length + ' citas, ' + porSala.slice(0, -1).join(', ') + ' y ' + porSala[porSala.length - 1] + '.';
    if (sin) t += ' Faltan ' + sin + ' por confirmar.';
    if (asis) t += asis === 1 ? ' Una la ha cogido el asistente por WhatsApp.' : ' ' + asis + ' las ha cogido el asistente por WhatsApp.';
    if (pend) t += pend === 1 ? ' Hay 1 chat esperando a que alguien de recepción conteste.' : ' Hay ' + pend + ' chats esperando a que alguien de recepción conteste.';
    t += ' Buen día.';
    caso(rz, (esHoy ? 'Hoy' : 'El ' + M.largo(fr)) + ', antes de abrir, al móvil de recepción', t, null);

    // Clientas que hace tiempo que no vienen (caso de ejemplo).
    var dm = bloque('Clientas que hace tiempo que no vienen', 'Cuando una clienta lleva meses sin venir, un mensaje cercano para que vuelva, siempre con la opción de darse de baja. Los meses los decidís vosotras.');
    var td = 'Hola Montse. Hace unos meses que no te vemos por Sinergy Esthetic y nos acordamos de ti. Si te apetece volver, te busco hueco cuando te vaya bien. Si prefieres no recibir estos mensajes, contesta BAJA.';
    caso(dm, 'Ejemplo, Montse F., última visita en junio', td, { nombre: 'Montse F.', contexto: 'Clienta: Montse F. Su última visita fue en junio, una higiene combo. El centro le ha escrito para que vuelva.' });
  }
  function contestarComo(acc, txt, lista) {
    if (S.ocupado) return;
    nuevaConversacion();
    if (acc.cita) {
      var c = acc.cita, v = S.citas.find(function (x) { return x.id === c.id; });
      if (v) v.mia = true;
      else S.citas.push({ id: c.id, fecha: c.fecha, hora: M.hhmm(c.ini), dur: c.fin - c.ini, sala: c.sala, servicio: c.trat, nombre: c.nombre, mia: true, origen: 'ejemplo', confirmada: !!c.confirmada });
      S.confirmar = c.id;
    }
    S.contexto = acc.contexto + ' Mensaje enviado: ' + txt;
    nota('Ahora eres ' + acc.nombre.replace(/\.$/, '') + '. Te acaba de llegar esto del centro:');
    burbuja('auto', txt, 'Mensaje automático');
    botones(lista || null);
    guardar();
    if (movil()) $('.lado-movil').scrollIntoView({ behavior: 'smooth' });
    else texto.focus({ preventScroll: true });
  }

  // ---------- avisos a recepción ----------
  var TIPOS = {
    nueva: 'Cita nueva por WhatsApp', cambio: 'Cita cambiada por WhatsApp', anulada: 'Cita anulada por WhatsApp',
    medica: 'Duda médica', reaccion: 'Reacción después de un tratamiento', queja: 'Queja', persona: 'Quiere hablar con una persona',
    precio: 'Quiere saber un precio', cita: 'Cita que no ha podido gestionar', otra: 'Necesita a una persona'
  };
  var DE_CITA = { nueva: 1, cambio: 1, anulada: 1 };
  function nuevoAviso(a, avisarEnChat) {
    S.avisos.unshift({ a: a, h: hora() });
    pintarAvisos(); pintarAuto(); guardar();
    if (avisarEnChat) nota('A recepción le acaba de llegar un aviso con el resumen. Míralo en «Avisos a recepción».');
  }
  function pintarAvisos() {
    var c = $('#avisos'); c.innerHTML = '';
    if (!S.avisos.length) c.appendChild(el('p', 'vacio', 'Todavía no hay avisos. Pide una cita, o cuenta que algo te ha sentado mal después de un tratamiento.'));
    S.avisos.forEach(function (x) {
      var cita = DE_CITA[x.a.tipo];
      var d = el('div', 'aviso' + (cita ? '' : ' aviso--persona'));
      var t = el('p', 'aviso__tit', (cita ? '📅 ' : '🔔 ') + (TIPOS[x.a.tipo] || 'Aviso')); t.appendChild(el('time', null, x.h));
      d.appendChild(t);
      d.appendChild(el('p', null, x.a.resumen));
      d.appendChild(el('p', 'aviso__meta', cita
        ? 'Ya está en la agenda. Recepción no tiene que hacer nada.'
        : 'El asistente ya le ha dicho a la clienta que la atiende una persona. El chat queda pendiente hasta que alguien de recepción le contesta.'));
      c.appendChild(d);
    });
    $('#n-avisos').textContent = S.avisos.length ? String(S.avisos.length) : '';
  }

  // ---------- arranque ----------
  var habia = recuperar();
  document.querySelectorAll('input[name="precios"]').forEach(function (r) { r.checked = (r.value === 'si') === S.precios; });
  if (habia && S.hilo.length) { hilo.innerHTML = ''; S.hilo.forEach(pintarBurbuja); hilo.scrollTop = hilo.scrollHeight; }
  cartelFicha();
  botones(S.botones);
  S.dia = primerDia();
  refrescar();
})();
