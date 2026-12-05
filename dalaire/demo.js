// Demo de Dalaire Clínica: chat con el asistente (flujo n8n «demo-dalaire»), agenda por cabinas y mensajes automáticos
// (flujo «demo-dalaire-panel», sin IA). Todo contra un calendario de pruebas.
(function () {
  'use strict';
  var URL_CHAT = 'https://paneln8n.seekialabs.com/webhook/demo-dalaire';
  var URL_PANEL = 'https://paneln8n.seekialabs.com/webhook/demo-dalaire-panel';
  var $ = function (s) { return document.querySelector(s); };
  var hilo = $('#hilo'), barra = $('#barra'), texto = $('#texto'), resp = $('#respuestas');
  var slug = (new URLSearchParams(location.search).get('d') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  var nuevoSid = function () { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  var S = { sid: nuevoSid(), precios: false, adoptadas: [], contexto: '', ocupado: false, panel: null, dia: null, avisos: [], foco: null };
  var SALAS = [['c1', 'Cabina 1 · Gloria'], ['c2', 'Cabina 2 · Esteticista'], ['med', 'Sala de medicina estética']];

  var hora = function () { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  var espera = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  // Texto con enlaces pulsables, sin innerHTML (los nombres y textos pueden venir de lo que escribe cualquiera).
  function conEnlaces(nodo, txt) {
    String(txt).split(/(https?:\/\/[^\s]+)/g).forEach(function (t, i) {
      if (i % 2) { var a = el('a', null, t); a.href = t; a.target = '_blank'; a.rel = 'noopener'; nodo.appendChild(a); }
      else if (t) nodo.appendChild(document.createTextNode(t));
    });
  }

  // ---------- chat ----------
  function burbuja(quien, txt, etiqueta, destino) {
    var b = el('div', 'burb burb--' + quien);
    if (etiqueta) b.appendChild(el('span', 'etq', etiqueta));
    conEnlaces(b, txt);
    b.appendChild(el('time', null, hora()));
    (destino || hilo).appendChild(b);
    if (!destino) hilo.scrollTop = hilo.scrollHeight;
    return b;
  }
  function nota(txt) { hilo.appendChild(el('div', 'nota', txt)); hilo.scrollTop = hilo.scrollHeight; }
  function escribiendo(on) {
    var e = hilo.querySelector('.escribe');
    $('#estado').textContent = on ? 'escribiendo…' : 'en línea';
    if (on && !e) { e = el('div', 'escribe'); e.innerHTML = '<i></i><i></i><i></i>'; hilo.appendChild(e); hilo.scrollTop = hilo.scrollHeight; }
    if (!on && e) e.remove();
  }
  function llamar(url, cuerpo) {
    var ctl = 'AbortController' in window ? new AbortController() : null;
    var corte = ctl ? setTimeout(function () { ctl.abort(); }, 90000) : 0;
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(corte); if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }
  function botones(lista) {
    resp.innerHTML = '';
    (lista || []).forEach(function (t) { var b = el('button', null, t); b.type = 'button'; b.addEventListener('click', function () { enviar(t); }); resp.appendChild(b); });
    resp.hidden = !(lista && lista.length);
  }

  async function enviar(txt) {
    txt = String(txt || '').trim();
    if (S.ocupado || !txt) return;
    S.ocupado = true; barra.classList.add('ocupada'); botones(null);
    burbuja('mia', txt);
    await espera(300);
    escribiendo(true);
    var cuerpo = { sessionId: S.sid, texto: txt, d: slug, precios: S.precios, adoptadas: S.adoptadas };
    if (S.contexto) { cuerpo.contexto = S.contexto; S.contexto = ''; }
    try {
      var r = await llamar(URL_CHAT, cuerpo);
      var ms = r.mensajes || [];
      for (var k = 0; k < ms.length; k++) {
        if (k > 0) { escribiendo(true); await espera(Math.min(1500, 400 + ms[k].length * 8)); }
        escribiendo(false); burbuja('suya', ms[k]);
      }
      escribiendo(false);
      if (r.aviso) nuevoAviso(r.aviso);
      if (r.cita) {
        nota(textoCita(r.cita));
        cargarPanel(r.cita);
      }
    } catch (e) {
      escribiendo(false);
      nota('No ha llegado la respuesta. Vuelve a enviarlo.');
      if (cuerpo.contexto) S.contexto = cuerpo.contexto;
      if (!texto.value) texto.value = txt;
    }
    S.ocupado = false; barra.classList.remove('ocupada');
    if (matchMedia('(hover: hover)').matches) texto.focus({ preventScroll: true });
  }
  function textoCita(c) {
    var f = fechaBonita(c.fecha);
    if (c.tipo === 'nueva') return 'En la agenda: ' + c.trat + ', ' + f + ' a las ' + c.hora + ', ' + c.sala + '.';
    if (c.tipo === 'cambio') return 'En la agenda: cita movida al ' + f + ' a las ' + c.hora + '.';
    if (c.tipo === 'anulada') return 'En la agenda: cita del ' + f + ' a las ' + c.hora + ' borrada, hueco libre otra vez.';
    if (c.tipo === 'confirmada') return 'En la agenda: cita del ' + f + ' marcada como confirmada.';
    return 'Agenda actualizada.';
  }
  function fechaBonita(f) {
    var d = (S.panel && S.panel.dias || []).find(function (x) { return x.fecha === f; });
    if (d) return d.largo;
    var p = f.split('-'); return p[2] + '/' + p[1];
  }

  barra.addEventListener('submit', function (e) { e.preventDefault(); var t = texto.value.trim(); if (!t) return; texto.value = ''; enviar(t); });
  document.querySelectorAll('[data-idea]').forEach(function (b) {
    b.addEventListener('click', function () { if (S.ocupado) return; enviar(b.textContent); });
  });
  function reiniciar(sinNota) {
    S.sid = nuevoSid(); S.adoptadas = []; S.contexto = ''; botones(null);
    hilo.innerHTML = '';
    if (!sinNota) nota('Conversación nueva. Escribe como si fueras otra clienta.');
  }
  $('#reiniciar').addEventListener('click', function () { if (!S.ocupado) reiniciar(); });
  document.querySelectorAll('input[name="precios"]').forEach(function (r) {
    r.addEventListener('change', function () {
      S.precios = r.value === 'si' && r.checked;
      nota(S.precios ? 'Ahora el asistente da precios orientativos de estética (precios de ejemplo, no los vuestros). Medicina estética, nunca.' : 'Ahora el asistente no da precios por WhatsApp, como hacéis ahora.');
    });
  });

  // ---------- pestañas ----------
  document.querySelectorAll('[data-tab]').forEach(function (t) {
    t.addEventListener('click', function () { pestana(t.dataset.tab); });
  });
  function pestana(id) {
    document.querySelectorAll('[data-tab]').forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.tab === id)); });
    ['agenda', 'auto', 'avisos'].forEach(function (x) { $('#tab-' + x).hidden = x !== id; });
  }

  // ---------- agenda ----------
  function cargarPanel(foco) {
    if (foco) S.foco = foco;
    return llamar(URL_PANEL, {}).then(function (p) {
      if (!p || !p.ok) throw new Error('panel');
      S.panel = p;
      if (S.foco && S.foco.fecha && p.dias.some(function (d) { return d.fecha === S.foco.fecha; })) S.dia = S.foco.fecha;
      if (!S.dia || !p.dias.some(function (d) { return d.fecha === S.dia; })) {
        var hoyOprox = p.dias.find(function (d) { return !d.pasado && d.citas.length; }) || p.dias[0];
        S.dia = hoyOprox && hoyOprox.fecha;
      }
      pintarDias(); pintarAgenda(); pintarAuto();
      if (foco) pestana('agenda');
    }).catch(function () { $('#rejilla').innerHTML = '<p class="cargando">No se ha podido cargar la agenda. Recarga la página.</p>'; });
  }
  function pintarDias() {
    var c = $('#dias'); c.innerHTML = '';
    S.panel.dias.forEach(function (d) {
      var b = el('button', d.pasado ? 'pasado' : '');
      b.type = 'button';
      b.appendChild(el('b', null, d.etiqueta));
      if (d.hoy) b.appendChild(document.createTextNode(' · hoy'));
      b.appendChild(document.createTextNode(' (' + d.citas.length + ')'));
      b.setAttribute('aria-pressed', String(d.fecha === S.dia));
      b.addEventListener('click', function () { S.dia = d.fecha; S.foco = null; pintarDias(); pintarAgenda(); });
      c.appendChild(b);
    });
  }
  var aMin = function (h) { var p = h.split(':'); return (+p[0]) * 60 + (+p[1]); };
  function pintarAgenda() {
    var d = S.panel.dias.find(function (x) { return x.fecha === S.dia; });
    var g = $('#rejilla'); g.innerHTML = '';
    if (!d) return;
    var INI = 600, FIN = 1200, K = 1.05, alto = (FIN - INI) * K;
    g.appendChild(el('div', 'col-cab', ''));
    SALAS.forEach(function (s) { g.appendChild(el('div', 'col-cab', s[1])); });
    var horas = el('div', 'horas'); horas.style.height = alto + 'px';
    for (var h = INI; h <= FIN; h += 60) { var sp = el('span', null, (h / 60) + ':00'); sp.style.top = ((h - INI) * K) + 'px'; horas.appendChild(sp); }
    g.appendChild(horas);
    var abiertos = d.tramos.map(function (t) { return [aMin(t[0]), aMin(t[1])]; });
    SALAS.forEach(function (s) {
      var col = el('div', 'col'); col.style.height = alto + 'px';
      for (var h = INI; h < FIN; h += 60) { var l = el('div', 'linea-h'); l.style.top = ((h - INI) * K) + 'px'; col.appendChild(l); }
      // franjas cerradas
      var desde = INI;
      abiertos.concat([[FIN, FIN]]).forEach(function (t) {
        if (t[0] > desde) { var z = el('div', 'cerrado'); z.style.top = ((desde - INI) * K) + 'px'; z.style.height = ((t[0] - desde) * K) + 'px'; col.appendChild(z); }
        desde = Math.max(desde, t[1]);
      });
      d.citas.filter(function (c) { return c.sala === s[0]; }).forEach(function (c) {
        var a = aMin(c.ini), b = aMin(c.fin);
        var bl = el('div', 'cita cita--' + s[0] + (c.origen === 'asistente' ? ' cita--asistente' : ''));
        bl.style.top = ((Math.max(a, INI) - INI) * K + 1) + 'px';
        bl.style.height = Math.max(24, (Math.min(b, FIN) - Math.max(a, INI)) * K - 2) + 'px';
        bl.appendChild(el('b', null, c.ini + ' ' + c.nombre));
        bl.appendChild(el('small', null, c.trat + (c.maquina && c.trat.indexOf(c.maquina) < 0 ? ' · máquina ' + c.maquina : '')));
        var est = el('small');
        if (c.confirmada) est.appendChild(el('span', 'ok', '✓ confirmada')); else est.appendChild(document.createTextNode('sin confirmar'));
        if (c.origen === 'asistente') est.appendChild(document.createTextNode(' · la apuntó el asistente'));
        if (c.programa) est.appendChild(document.createTextNode(' · programa ' + c.programa));
        bl.appendChild(est);
        if (S.foco && S.foco.fecha === d.fecha && S.foco.hora === c.ini) bl.classList.add('nueva');
        col.appendChild(bl);
      });
      g.appendChild(col);
    });
    var ley = el('div', 'leyenda');
    ley.innerHTML = '<span><i style="background:var(--c1)"></i>Cabina 1</span><span><i style="background:var(--c2)"></i>Cabina 2</span><span><i style="background:var(--med)"></i>Medicina estética</span><span><i style="outline:2px solid var(--marca);outline-offset:-2px;background:#fff"></i>La apuntó el asistente</span>';
    g.parentNode.querySelectorAll('.leyenda').forEach(function (x) { x.remove(); });
    g.after(ley);
  }

  // ---------- mensajes automáticos ----------
  function bloque(titulo, regla) {
    var s = el('section', 'auto');
    var izq = el('div'); izq.appendChild(el('h3', null, titulo)); izq.appendChild(el('p', 'auto__regla', regla));
    var der = el('div', 'auto__casos');
    s.appendChild(izq); s.appendChild(der);
    $('#auto').appendChild(s);
    return der;
  }
  function caso(destino, cuando, txt, notaTxt, pie, accion) {
    var c = el('div', 'caso');
    if (cuando) c.appendChild(el('p', 'caso__cuando', cuando));
    var b = burbuja('auto', txt, 'Dalaire Clínica', c);
    if (accion && accion.botones) b.appendChild(el('span', 'etq', '[ ' + accion.botones.join(' ]   [ ') + ' ]'));
    if (notaTxt) c.appendChild(el('p', 'caso__nota', notaTxt));
    if (pie || accion) {
      var p = el('div', 'caso__pie');
      p.appendChild(el('small', null, pie || ''));
      if (accion) { var bt = el('button', 'contestar', 'Contestar como ' + accion.nombre.split(' ')[0]); bt.type = 'button'; bt.addEventListener('click', function () { contestarComo(accion); }); p.appendChild(bt); }
      c.appendChild(p);
    }
    destino.appendChild(c);
  }
  function pintarAuto() {
    var p = S.panel; $('#auto').innerHTML = '';
    var r = bloque('Recordatorio y confirmación', 'Sale solo el día antes a las 11:00, aunque sea festivo o lunes y la clínica esté cerrada, con dos botones. La cita se marca confirmada en la agenda. A quien no conteste, se le avisa otra vez por la tarde y a Irene le llega la lista.');
    p.recordatorios.slice(0, 2).forEach(function (d) {
      var m = d.mensajes.find(function (x) { return !x.confirmada; }) || d.mensajes[0];
      if (!m) return;
      var otros = d.mensajes.filter(function (x) { return x !== m; }).map(function (x) { return x.nombre.split(' ')[0] + ' ' + x.hora; });
      caso(r, 'Sale el ' + d.envio + ' · ' + d.mensajes.length + (d.mensajes.length === 1 ? ' cita' : ' citas') + ' del ' + d.dia, m.texto, d.nota,
        otros.length ? 'También a ' + otros.join(', ') : '', { nombre: m.nombre, texto: m.texto, adoptadas: [m.id], botones: m.botones });
    });
    var c = bloque('Cumpleaños con regalo', 'Sale a las 10:00 del día de su cumpleaños. El regalo lo decide Irene; aquí va uno de ejemplo.');
    p.cumple.forEach(function (x) { caso(c, 'Sale ' + x.envio + ' · ' + x.nombre, x.texto, '', '', { nombre: x.nombre, texto: x.texto, contexto: x.contexto }); });
    var rs = bloque('Reseña, de una en una', 'Dos horas después de la cita, un gracias con el enlace de Google, a todas por igual, porque Google no permite pedírsela solo a las contentas. Si alguna contesta con algo malo, aviso a Irene. Como mucho 3 al día y separadas, de 10:00 a 21:00, para que no entren de golpe.');
    if (p.resenas.length) {
      var x = p.resenas[p.resenas.length - 1];
      var lista = p.resenas.map(function (y) { return y.nombre.split(' ')[0] + ', ' + y.envio + ' (' + y.estado + ')'; }).join(' · ');
      caso(rs, 'Sale ' + x.envio + ' · ' + x.nombre + ', vino el ' + x.visita, x.texto, 'Si contesta contenta: «' + x.siBien + '»', 'Cola: ' + lista, { nombre: x.nombre, texto: x.texto, contexto: x.contexto });
    } else rs.appendChild(el('p', 'vacio', 'No hay visitas de los últimos días en la agenda de prueba.'));
    var pr = bloque('Programas de 4 sesiones', 'Si pasan 10 días sin próxima cita, le escribe para seguir. Al mes de terminar, le propone el mantenimiento.');
    p.programas.forEach(function (x) { caso(pr, x.nombre + ' · ' + x.estado, x.texto, '', x.regla, { nombre: x.nombre, texto: x.texto, contexto: x.contexto }); });
    var dm = bloque('Clientas que no vuelven', 'A los 4 meses sin venir y sin cita. Solo estética: medicina estética no hace promociones. Con la opción de darse de baja y como mucho 10 a la semana.');
    p.dormidas.forEach(function (x) { caso(dm, x.nombre + ' · ' + x.estado, x.texto, '', '', { nombre: x.nombre, texto: x.texto, contexto: x.contexto }); });
    var rz = bloque('Resumen de la mañana para Irene', 'Cada mañana a las 9:00, a su móvil. Sin abrir la agenda sabe cómo va el día.');
    var q = p.resumen;
    var t = 'Buenos días, Irene. El ' + q.dia + ' tenéis ' + q.total + (q.total === 1 ? ' cita' : ' citas') +
      (!q.total ? '.' : q.sinConfirmar.length ? ', ' + q.confirmadas + ' confirmadas. Sin confirmar ' + q.sinConfirmar.join(', ') + '.' : ', todas confirmadas.') +
      ' El asistente ha apuntado ' + q.delAsistente + (q.delAsistente === 1 ? ' cita nueva' : ' citas nuevas') + ' que están por venir.';
    caso(rz, 'Sale ' + q.envio, t, '', '', null);
  }
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  function contestarComo(a) {
    if (S.ocupado) return;
    reiniciar(true);
    S.adoptadas = a.adoptadas || [];
    S.contexto = a.contexto ? a.contexto + ' Mensaje enviado: ' + a.texto : a.texto;
    nota('Ahora eres ' + a.nombre + '. Te acaba de llegar esto de la clínica:');
    burbuja('auto', a.texto, 'Mensaje automático');
    botones(a.botones || null);
    if (innerWidth < 980) $('.lado-movil').scrollIntoView({ behavior: 'smooth' });
    texto.focus({ preventScroll: true });
  }

  // ---------- avisos a Irene ----------
  var TIPOS = { queja: 'Queja', medica: 'Duda médica', persona: 'Quiere hablar con una persona', regalo: 'Tarjeta regalo', precio: 'Quiere saber el precio', ginecologia: 'Ginecología', otra: 'Necesita a una persona' };
  function nuevoAviso(a) {
    S.avisos.unshift({ a: a, h: hora() });
    var c = $('#avisos'); c.innerHTML = '';
    S.avisos.forEach(function (x) {
      var d = el('div', 'aviso');
      d.appendChild(el('p', 'aviso__tit', '🔔 ' + (TIPOS[x.a.tipo] || 'Aviso') + ' · ' + x.h));
      d.appendChild(el('p', null, x.a.resumen));
      d.appendChild(el('p', 'aviso__meta', 'Le llega a Irene al móvil. El chat queda pendiente en el WhatsApp de la clínica hasta que alguien lo atiende.'));
      c.appendChild(d);
    });
    $('#n-avisos').textContent = String(S.avisos.length);
    nota('A Irene le acaba de llegar un aviso. Míralo en «Avisos a Irene».');
  }

  cargarPanel();
})();
