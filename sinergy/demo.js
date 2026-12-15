// Demo de Sinergy Esthetic: chat con el asistente (flujo n8n «demo-sinergy») y, al lado, lo que ve el centro.
// La agenda es de EJEMPLO y sale de motor.js, el mismo archivo que usa el flujo: lo que se ve aquí es lo que mira el asistente.
// Las citas que apunta el asistente se guardan en la página y viajan con cada mensaje. No hay calendario externo.
(function () {
  'use strict';
  var URL_CHAT = 'https://paneln8n.seekialabs.com/webhook/demo-sinergy';
  var M = window.MOTOR;
  var $ = function (s) { return document.querySelector(s); };
  var hilo = $('#hilo'), barra = $('#barra'), texto = $('#texto');
  var slug = (new URLSearchParams(location.search).get('d') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  var nuevoSid = function () { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  var S = { sid: nuevoSid(), precios: true, citas: [], ocupado: false, dia: null, avisos: [], foco: null };
  var SALA = {}; M.SALAS.forEach(function (s) { SALA[s[0]] = s[1]; });
  var EN = { laser: 'en la sala de láser', facial: 'en la cabina facial', cuerpo: 'en la cabina corporal', unas: 'en uñas, cera y pestañas' };

  var hora = function () { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  var espera = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var movil = function () { return innerWidth < 980; };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  // Texto con enlaces pulsables, sin innerHTML: lo que escribe cualquiera nunca se interpreta como HTML.
  function conEnlaces(nodo, txt) {
    String(txt).split(/(https?:\/\/[^\s]+)/g).forEach(function (t, i) {
      if (i % 2) { var a = el('a', null, t); a.href = t; a.target = '_blank'; a.rel = 'noopener'; nodo.appendChild(a); }
      else if (t) nodo.appendChild(document.createTextNode(t));
    });
  }

  // ---------- chat ----------
  function burbuja(quien, txt) {
    var b = el('div', 'burb burb--' + quien);
    conEnlaces(b, txt);
    b.appendChild(el('time', null, hora()));
    hilo.appendChild(b); hilo.scrollTop = hilo.scrollHeight;
    return b;
  }
  function nota(txt, cls) { hilo.appendChild(el('div', 'nota' + (cls ? ' ' + cls : ''), txt)); hilo.scrollTop = hilo.scrollHeight; }
  function escribiendo(on) {
    var e = hilo.querySelector('.escribe');
    $('#estado').textContent = on ? 'escribiendo…' : 'en línea';
    if (on && !e) { e = el('div', 'escribe'); e.innerHTML = '<i></i><i></i><i></i>'; hilo.appendChild(e); hilo.scrollTop = hilo.scrollHeight; }
    if (!on && e) e.remove();
  }
  function llamar(cuerpo) {
    var ctl = 'AbortController' in window ? new AbortController() : null;
    var corte = ctl ? setTimeout(function () { ctl.abort(); }, 90000) : 0;
    return fetch(URL_CHAT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(corte); if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }
  // Primero las citas de esta conversación (las únicas que puede cambiar o anular), luego las demás. El flujo acepta 10.
  function citasParaEnviar() {
    var mias = S.citas.filter(function (c) { return c.mia; }), otras = S.citas.filter(function (c) { return !c.mia; });
    return mias.concat(otras.slice(-Math.max(0, 10 - mias.length))).slice(0, 10);
  }

  async function enviar(txt) {
    txt = String(txt || '').trim();
    if (S.ocupado || !txt) return;
    S.ocupado = true; barra.classList.add('ocupada');
    burbuja('mia', txt);
    await espera(300);
    escribiendo(true);
    try {
      var r = await llamar({ sessionId: S.sid, texto: txt, d: slug, precios: S.precios, citas: citasParaEnviar() });
      var ms = r.mensajes || [];
      for (var k = 0; k < ms.length; k++) {
        if (k > 0) { escribiendo(true); await espera(Math.min(1500, 400 + ms[k].length * 8)); }
        escribiendo(false); burbuja('suya', ms[k]);
      }
      escribiendo(false);
      if (r.cita) aplicarCita(r.cita);
      if (r.aviso) nuevoAviso(r.aviso, true);
    } catch (e) {
      escribiendo(false);
      nota('No ha llegado la respuesta. Vuelve a enviarlo.');
      if (!texto.value) texto.value = txt;
    }
    S.ocupado = false; barra.classList.remove('ocupada');
    if (matchMedia('(hover: hover)').matches) texto.focus({ preventScroll: true });
  }

  function aplicarCita(c) {
    var donde = movil() ? ' Mírala en la agenda, más abajo.' : '';
    if (c.tipo === 'nueva') {
      S.citas.push({ id: c.id, fecha: c.fecha, hora: c.hora, dur: c.dur, sala: c.sala, servicio: c.servicio, nombre: c.nombre, mia: true });
      nota('En la agenda: ' + c.servicio + ', ' + c.largo + ' a las ' + c.hora + ', ' + SALA[c.sala] + '.' + donde, 'nota--cita');
      nuevoAviso({ tipo: 'nueva', resumen: c.nombre + ' ha reservado ' + c.servicio + ' el ' + c.largo + ' a las ' + c.hora + ', ' + EN[c.sala] + '.' }, false);
    } else if (c.tipo === 'cambio') {
      var v = S.citas.find(function (x) { return x.id === c.id; });
      if (v) { v.fecha = c.fecha; v.hora = c.hora; }
      nota('En la agenda: cita movida al ' + c.largo + ' a las ' + c.hora + '. El hueco de antes queda libre.' + donde, 'nota--cita');
      nuevoAviso({ tipo: 'cambio', resumen: c.nombre + ' ha cambiado ' + c.servicio + (c.antes ? ' del ' + c.antes.largo + ' a las ' + c.antes.hora : '') + ' al ' + c.largo + ' a las ' + c.hora + '.' }, false);
    } else if (c.tipo === 'anulada') {
      S.citas = S.citas.filter(function (x) { return x.id !== c.id; });
      nota('En la agenda: cita del ' + c.largo + ' a las ' + c.hora + ' anulada. El hueco queda libre otra vez.', 'nota--cita');
      nuevoAviso({ tipo: 'anulada', resumen: c.nombre + ' ha anulado ' + c.servicio + ' del ' + c.largo + ' a las ' + c.hora + '. El hueco ya está libre en la agenda.' }, false);
    }
    S.dia = c.fecha; S.foco = c.tipo === 'anulada' ? null : c.id;
    pestana('agenda'); pintarDias(); pintarAgenda();
  }

  barra.addEventListener('submit', function (e) { e.preventDefault(); var t = texto.value.trim(); if (!t) return; texto.value = ''; enviar(t); });
  document.querySelectorAll('[data-idea]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (S.ocupado) return;
      if (movil()) $('.movil').scrollIntoView({ behavior: 'smooth', block: 'start' });
      enviar(b.textContent);
    });
  });
  $('#reiniciar').addEventListener('click', function () {
    if (S.ocupado) return;
    S.sid = nuevoSid();
    S.citas.forEach(function (c) { c.mia = false; });
    hilo.innerHTML = '';
    nota('Conversación nueva. Escribe como si fueras otra clienta. Las citas de antes siguen en la agenda.');
    pintarAgenda();
  });
  document.querySelectorAll('input[name="precios"]').forEach(function (r) {
    r.addEventListener('change', function () {
      if (!r.checked) return;
      S.precios = r.value === 'si';
      nota(S.precios
        ? 'Ahora el asistente da los precios de vuestra tarifa de SaDPe, con lo que dura cada tratamiento.'
        : 'Ahora el asistente no da precios. Explica el tratamiento y lo que dura, ofrece hora, y el precio lo confirma recepción.');
    });
  });

  // ---------- pestañas ----------
  document.querySelectorAll('[data-tab]').forEach(function (t) { t.addEventListener('click', function () { pestana(t.dataset.tab); }); });
  function pestana(id) {
    document.querySelectorAll('[data-tab]').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.tab === id)); });
    ['agenda', 'avisos'].forEach(function (x) { $('#tab-' + x).hidden = x !== id; });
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
  function pintarDias() {
    var c = $('#dias'); c.innerHTML = '';
    semana().forEach(function (d) {
      var b = el('button', d.abierto ? '' : 'cerrado-d'); b.type = 'button';
      b.appendChild(el('b', null, d.corto));
      var n = S.citas.filter(function (x) { return x.fecha === d.fecha; }).length;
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
        bl.title = M.hhmm(c.ini) + ' a ' + M.hhmm(c.fin) + ', ' + c.nombre + ', ' + c.trat + (asis ? ', la apuntó el asistente por WhatsApp' : '');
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
        if (asis && c.id === S.foco) bl.classList.add('nueva');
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

  // ---------- avisos a recepción ----------
  var TIPOS = {
    nueva: 'Cita nueva por WhatsApp', cambio: 'Cita cambiada por WhatsApp', anulada: 'Cita anulada por WhatsApp',
    medica: 'Duda médica', reaccion: 'Reacción después de un tratamiento', queja: 'Queja', persona: 'Quiere hablar con una persona',
    precio: 'Quiere saber un precio', cita: 'Cita que no ha podido gestionar', otra: 'Necesita a una persona'
  };
  var DE_CITA = { nueva: 1, cambio: 1, anulada: 1 };
  function nuevoAviso(a, avisarEnChat) {
    S.avisos.unshift({ a: a, h: hora() });
    pintarAvisos();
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
    var n = S.avisos.filter(function (x) { return !DE_CITA[x.a.tipo]; }).length;
    $('#n-avisos').textContent = S.avisos.length ? String(S.avisos.length) : '';
    pintarResumen(n);
  }
  // Lo que recibiría recepción cada mañana, sacado de la agenda de ejemplo del día abierto más cercano.
  function pintarResumen(pendientes) {
    var f = primerDia(), cs = M.citasDia(f, S.citas), hoy = f === M.ahoraMadrid().fecha;
    var sin = cs.filter(function (c) { return c.origen !== 'asistente' && !c.confirmada; }).length;
    var asis = cs.filter(function (c) { return c.origen === 'asistente'; }).length;
    var porSala = M.SALAS.map(function (s) { var n = cs.filter(function (c) { return c.sala === s[0]; }).length; return n + ' ' + EN[s[0]]; });
    var t = 'Buenos días. ' + (hoy ? 'Hoy' : 'El ' + M.largo(f)) + ' tenéis ' + cs.length + ' citas, ' + porSala.slice(0, -1).join(', ') + ' y ' + porSala[porSala.length - 1] + '.';
    if (sin) t += ' Faltan ' + sin + ' por confirmar.';
    if (asis) t += asis === 1 ? ' Una la ha cogido el asistente por WhatsApp.' : ' ' + asis + ' las ha cogido el asistente por WhatsApp.';
    if (pendientes) t += pendientes === 1 ? ' Hay 1 chat esperando a que alguien de recepción conteste.' : ' Hay ' + pendientes + ' chats esperando a que alguien de recepción conteste.';
    t += ' Buen día.';
    $('#resumen').textContent = t;
  }

  S.dia = primerDia();
  pintarDias(); pintarAgenda(); pintarAvisos();
})();
