// Demo para instaladoras: formulario del anuncio → chat con el asistente de Ejemplo Solar (flujo de n8n)
// y la hoja de visita que se rellena con lo que va saliendo.
(function () {
  'use strict';
  var URL_DEMO = 'https://paneln8n.seekialabs.com/webhook/demo-instaladoras';
  var $ = function (s) { return document.querySelector(s); };
  var hilo = $('#hilo'), barra = $('#barra'), texto = $('#texto'), atajo = $('#atajo');
  var slug = (new URLSearchParams(location.search).get('d') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  var sid = 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  var lead = null, ocupado = false, envioForm = 0;
  var INTERES = { placas: 'Placas solares', placas_bateria: 'Placas solares con batería', aerotermia: 'Aerotermia', cargador: 'Cargador para coche eléctrico', bateria: 'Batería para sus placas' };

  // Reloj del móvil
  var hora = function () { var d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  var reloj = function () { document.querySelectorAll('.js-hora').forEach(function (e) { e.textContent = hora(); }); };
  reloj(); setInterval(reloj, 20000);

  // Hoja de visita
  document.querySelectorAll('.hoja__filas > div').forEach(function (f) { f.classList.add('vacio'); });
  function fila(clave, valor) {
    var f = document.querySelector('.hoja__filas [data-f="' + clave + '"]');
    if (!f || !valor) return;
    var dd = f.querySelector('dd');
    if (dd.textContent === valor) return;
    dd.textContent = valor;
    f.classList.remove('vacio');
    f.classList.add('recien');
    setTimeout(function () { f.classList.remove('recien'); }, 60);
  }
  function hojaConLectura(l) {
    if (!l || !l.lineas || !l.lineas.length) return;
    var ls = l.lineas.map(function (s) { return String(s).replace(/ · /g, ', '); });
    if (ls.length >= 4) {
      fila('factura', ls[0] + (ls[1] ? '\n' + ls[1] : ''));
      fila('encaja', ls[2]);
      fila('precio', ls[3]);
    } else {
      fila('factura', ls.join('\n'));
    }
  }
  function hojaConVisita(v) {
    if (!v) return;
    fila('visita', [v.cuando, v.que].filter(Boolean).join(', '));
    fila('direccion', v.direccion);
  }

  // Chat
  function burbuja(quien, txt, img) {
    var b = document.createElement('div');
    b.className = 'burb entra burb--' + quien;
    if (img) { var i = new Image(); i.src = img; i.alt = 'Foto enviada'; b.appendChild(i); }
    if (txt) b.appendChild(document.createTextNode(txt));
    var t = document.createElement('time'); t.textContent = hora(); b.appendChild(t);
    hilo.appendChild(b);
    hilo.scrollTop = hilo.scrollHeight;
    return b;
  }
  function nota(txt) {
    var n = document.createElement('div'); n.className = 'nota'; n.textContent = txt; hilo.appendChild(n);
    hilo.scrollTop = hilo.scrollHeight;
  }
  function escribiendo(on) {
    var e = hilo.querySelector('.escribe');
    $('#chat-estado').textContent = on ? 'escribiendo…' : 'asistente virtual';
    if (on && !e) { e = document.createElement('div'); e.className = 'escribe'; e.innerHTML = '<i></i><i></i><i></i>'; e.setAttribute('aria-label', 'Escribiendo'); hilo.appendChild(e); hilo.scrollTop = hilo.scrollHeight; }
    if (!on && e) e.remove();
  }
  var espera = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  function llamar(cuerpo) {
    var ctl = 'AbortController' in window ? new AbortController() : null;
    var corte = ctl ? setTimeout(function () { ctl.abort(); }, 90000) : 0;
    return fetch(URL_DEMO, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(corte); if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }

  async function mostrar(res) {
    var ms = (res && res.mensajes) || [];
    for (var k = 0; k < ms.length; k++) {
      if (k > 0) { escribiendo(true); await espera(Math.min(1600, 450 + ms[k].length * 9)); }
      escribiendo(false);
      burbuja('suya', ms[k]);
      if (/factura/i.test(ms[k]) && /foto|manda/i.test(ms[k]) && !atajo.dataset.usado) atajo.hidden = false;
    }
    escribiendo(false);
    hojaConLectura(res && res.lectura);
    hojaConVisita(res && res.visita);
  }

  async function enviar(txt, img) {
    if (ocupado || (!txt && !img)) return;
    ocupado = true; barra.classList.add('ocupada');
    burbuja('mia', txt, img);
    await espera(350);
    escribiendo(true);
    try {
      var res = await llamar({ sessionId: sid, tipo: 'mensaje', texto: txt || '', imagen: img || '', lead: lead, d: slug });
      await mostrar(res);
    } catch (e) {
      escribiendo(false);
      nota('No ha llegado la respuesta. Vuelve a enviarlo.');
      if (txt && !texto.value) texto.value = txt;
    }
    ocupado = false; barra.classList.remove('ocupada');
    if (matchMedia('(hover: hover)').matches) texto.focus({ preventScroll: true });
  }

  // Foto: se reduce en el navegador antes de mandarla (máx. 1600 px, JPEG)
  function reducir(fuente) {
    return new Promise(function (ok, mal) {
      var img = new Image();
      img.onload = function () {
        var max = 1600, w = img.naturalWidth, h = img.naturalHeight, f = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = mal;
      img.src = fuente;
    });
  }
  $('#foto').addEventListener('change', function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f || ocupado) return;
    var u = URL.createObjectURL(f);
    reducir(u).then(function (d) { URL.revokeObjectURL(u); enviar(texto.value.trim(), d); texto.value = ''; })
      .catch(function () { nota('Esa foto no se puede abrir. Prueba con otra en JPG o PNG.'); });
  });
  $('#factura-ejemplo').addEventListener('click', function () {
    if (ocupado) return;
    atajo.hidden = true; atajo.dataset.usado = '1';
    reducir('/instaladoras/factura-ejemplo.jpg').then(function (d) { enviar('Te mando la factura', d); });
  });
  barra.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = texto.value.trim(); if (!t) return;
    texto.value = ''; enviar(t);
  });

  // Formulario del anuncio
  $('#form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var fd = new FormData(this), err = $('#form-error'), btn = this.querySelector('.form__enviar');
    lead = { nombre: String(fd.get('nombre') || '').trim(), municipio: String(fd.get('municipio') || '').trim(), interes: fd.get('interes'), vivienda: fd.get('vivienda') };
    if (!lead.nombre || !lead.municipio) { err.textContent = 'Pon un nombre y un municipio, aunque sean inventados.'; err.hidden = false; return; }
    err.hidden = true; btn.disabled = true; btn.textContent = 'Enviando…';
    envioForm = Date.now();
    fila('cliente', lead.nombre); fila('municipio', lead.municipio); fila('interes', INTERES[lead.interes]); fila('vivienda', lead.vivienda);
    try {
      var res = await llamar({ sessionId: sid, tipo: 'lead', lead: lead, d: slug });
      $('#pant-form').hidden = true; $('#pant-chat').hidden = false;
      document.querySelector('.js-reiniciar').hidden = false;
      nota('Has enviado el formulario del anuncio a las ' + hora() + '. Ejemplo Solar te escribe por WhatsApp.');
      escribiendo(true);
      await espera(900);
      var s = Math.max(1, Math.round((Date.now() - envioForm) / 1000));
      fila('respuesta', (s <= 1 ? 'Al segundo' : 'A los ' + s + ' segundos') + ' de enviar el formulario');
      await mostrar(res);
      if (matchMedia('(hover: hover)').matches) texto.focus({ preventScroll: true });
    } catch (x) {
      btn.disabled = false; btn.textContent = 'Enviar';
      err.textContent = 'No se ha podido enviar. Revisa la conexión y vuelve a probar.'; err.hidden = false;
    }
  });

  document.querySelector('.js-reiniciar').addEventListener('click', function () { location.reload(); });
})();
