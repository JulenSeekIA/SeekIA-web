// Motor de la demo web de Sinergy Esthetic: horario real (Maps), agenda de EJEMPLO por salas y horas libres.
// El mismo archivo lo usan la página (seekia-web/sinergy/motor.js) y el flujo n8n (se pega delante de cada nodo de código),
// así la agenda que ve Verónica y la que mira el asistente son la misma. Las citas de ejemplo salen de una semilla por día:
// cada día se ve igual en cualquier navegador. Las que apunta el asistente las guarda la página y las manda en cada mensaje.
var MOTOR = (function () {
  'use strict';
  // Horario de Google Maps (en minutos desde las 0:00). 0 = domingo.
  var HORARIO = { 0: [], 1: [[840, 1260]], 2: [[840, 1200]], 3: [[570, 750], [840, 1200]], 4: [[570, 1080]], 5: [[570, 1080]], 6: [[600, 840]] };
  // Festivos en El Prat (Cataluña): ese día, cerrado.
  var FESTIVOS = { '2026-12-25': 'Navidad', '2026-12-26': 'Sant Esteve', '2027-01-01': 'Año Nuevo', '2027-01-06': 'Reyes' };
  var SALAS = [['laser', 'Sala de láser'], ['facial', 'Cabina facial'], ['cuerpo', 'Cabina corporal'], ['unas', 'Uñas, cera y pestañas']];
  var DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var DCORTO = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  // Citas de ejemplo por sala: [tratamiento, minutos]. Inventadas, con tratamientos y duraciones de su tarifa.
  var PLANT = {
    laser: [['Láser piernas enteras', 15], ['Láser axilas e ingles', 15], ['Láser piernas y axilas', 30], ['Láser espalda', 15], ['Láser facial completo', 15],
      ['Información de depilación láser', 30], ['Apilus eléctrica', 30], ['Eliminación de tatuaje 6 cm', 30], ['Láser brazos completos', 15], ['Láser ingles brasileñas', 15]],
    facial: [['Higiene facial básica', 60], ['Higiene combo', 60], ['HIFU papada', 30], ['HIFU rostro completo', 60], ['FHOS rostro completo', 30], ['Cápsula del tiempo', 60],
      ['Microblading cejas', 120], ['Información facial y corporal', 30], ['Hollywood peel', 30], ['Plasma párpados', 90], ['Carbón activo + pixel', 45]],
    cuerpo: [['Masaje descontracturante 45 min', 45], ['Presoterapia', 45], ['Titans 30', 45], ['LPG', 30], ['HIFU abdomen', 45], ['Chocolaterapia corporal', 90],
      ['Radiofrecuencia corporal', 30], ['Masaje relajante 60 min', 60], ['Drenaje linfático', 60], ['Maderoterapia', 45]],
    unas: [['Esmaltado permanente de manos', 60], ['Pedicura completa', 60], ['Relleno pelo a pelo', 60], ['Lifting y tinte de pestañas', 60], ['Cera piernas enteras', 30],
      ['Diseño de cejas', 15], ['Relleno acrílicas', 75], ['Extensiones pelo a pelo', 75], ['Cera axilas e ingles', 15], ['Pedicura básica', 45]]
  };
  var NOMBRES = ['Laura M.', 'Marta G.', 'Noelia R.', 'Cristina P.', 'Paula S.', 'Raquel T.', 'Silvia B.', 'Núria C.', 'Montse F.', 'Lorena V.', 'Mireia A.',
    'Judith L.', 'Patricia N.', 'Elena O.', 'Rocío D.', 'Jordi P.', 'Marc R.', 'Ainhoa E.', 'Carla J.', 'Gemma H.', 'Yolanda K.', 'Anna Q.', 'Sonia I.', 'Rubén M.'];

  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(m) { return Math.floor(m / 60) + ':' + dos(m % 60); }
  function aMin(h) { var p = String(h).split(':'); return (+p[0]) * 60 + (+(p[1] || 0)); }
  function sumaDias(f, n) { var d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diaSemana(f) { return new Date(f + 'T12:00:00Z').getUTCDay(); }
  function tramosDe(f) { return FESTIVOS[f] ? [] : (HORARIO[diaSemana(f)] || []); }
  function largo(f) { var d = new Date(f + 'T12:00:00Z'); return DIAS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' de ' + MESES[d.getUTCMonth()]; }
  function corto(f) { var d = new Date(f + 'T12:00:00Z'); return DCORTO[d.getUTCDay()] + ' ' + d.getUTCDate(); }

  function ahoraMadrid(fecha) {
    var p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(fecha || new Date()).forEach(function (x) { p[x.type] = x.value; });
    var f = p.year + '-' + p.month + '-' + p.day;
    return { fecha: f, min: (+p.hour % 24) * 60 + (+p.minute), texto: largo(f) + ', ' + (+p.hour % 24) + ':' + p.minute };
  }

  // Semilla por día y sala: siempre las mismas citas de ejemplo para ese día.
  function rng(txt) {
    var h = 1779033703 ^ txt.length;
    for (var i = 0; i < txt.length; i++) { h = Math.imul(h ^ txt.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    };
  }
  function base(f) {
    var tramos = tramosDe(f), out = [];
    SALAS.forEach(function (s, si) {
      var r = rng(f + '|' + s[0]), pl = PLANT[s[0]];
      tramos.forEach(function (t) {
        var m = t[0] + (r() < 0.5 ? 0 : 15);
        while (m < t[1]) {
          if (r() < 0.45) { m += r() < 0.5 ? 30 : 45; continue; }
          var cab = pl.filter(function (p) { return m + p[1] <= t[1]; });
          if (!cab.length) break;
          var p = cab[Math.floor(r() * cab.length)];
          out.push({ id: 'b-' + f + '-' + s[0] + '-' + m, sala: s[0], fecha: f, ini: m, fin: m + p[1], trat: p[0], nombre: NOMBRES[Math.floor(r() * NOMBRES.length)], origen: 'ejemplo', confirmada: r() < 0.6 });
          m += p[1] + (r() < 0.3 ? 15 : 0);
        }
      });
    });
    return out;
  }
  // Las del asistente vienen de la página: {id, fecha, hora, dur, sala, servicio, nombre}. Una cita de ejemplo que la página
  // «adopta» (para contestar a un recordatorio) viaja con el mismo id y sustituye a la de ejemplo; si se anula, va con anulada: true.
  function propias(extra, f) {
    return (extra || []).filter(function (c) { return c && c.fecha === f && !c.anulada; }).map(function (c) {
      var a = aMin(c.hora);
      return { id: c.id, sala: c.sala, fecha: f, ini: a, fin: a + (+c.dur || 30), trat: c.servicio, nombre: c.nombre, origen: c.origen || 'asistente', confirmada: c.confirmada !== undefined ? !!c.confirmada : true };
    });
  }
  function citasDia(f, extra) {
    var fuera = {}; (extra || []).forEach(function (c) { if (c && c.id) fuera[c.id] = 1; });
    return base(f).filter(function (c) { return !fuera[c.id]; }).concat(propias(extra, f)).sort(function (a, b) { return a.ini - b.ini; });
  }

  // Hora libre: dentro del horario, sin pisar otra cita de esa sala y, si es hoy, con 1 h de margen.
  function libre(f, sala, ini, dur, extra, ahora, ignorarId) {
    var tramos = tramosDe(f), fin = ini + dur;
    if (!tramos.some(function (t) { return ini >= t[0] && fin <= t[1]; })) return false;
    if (ahora && (f < ahora.fecha || (f === ahora.fecha && ini < ahora.min + 60))) return false;
    return !citasDia(f, extra).some(function (c) { return c.sala === sala && c.id !== ignorarId && c.ini < fin && ini < c.fin; });
  }
  // Tramos libres de una sala un día (para el asistente): [[ini, fin], ...]
  function intervalos(f, sala, extra, ahora) {
    var tramos = tramosDe(f), cs = citasDia(f, extra).filter(function (c) { return c.sala === sala; }), out = [];
    tramos.forEach(function (t) {
      var a = t[0];
      if (ahora && f === ahora.fecha) a = Math.max(a, Math.ceil((ahora.min + 60) / 15) * 15);
      cs.forEach(function (c) { if (c.fin <= a || c.ini >= t[1]) return; if (c.ini > a && c.ini - a >= 15) out.push([a, Math.min(c.ini, t[1])]); a = Math.max(a, c.fin); });
      if (t[1] - a >= 15) out.push([a, t[1]]);
    });
    return out;
  }
  // Primeras horas libres para una duración, en saltos de 15 min, repartidas en días distintos si se puede.
  function proponer(sala, dur, extra, ahora, n, desde) {
    var out = [], f = desde || ahora.fecha;
    for (var i = 0; i < 14 && out.length < (n || 2); i++, f = sumaDias(f, 1)) {
      var tr = tramosDe(f);
      var encontrado = false;
      for (var k = 0; k < tr.length && !encontrado; k++) {
        for (var m = tr[k][0]; m + dur <= tr[k][1]; m += 15) {
          if (libre(f, sala, m, dur, extra, ahora)) { out.push({ fecha: f, hora: hhmm(m), largo: largo(f) }); encontrado = true; break; }
        }
      }
    }
    return out;
  }
  // Días que enseña la agenda: hoy y los 6 siguientes.
  function dias(ahora, n) {
    var out = [];
    for (var i = 0; i < (n || 7); i++) {
      var f = sumaDias(ahora.fecha, i), t = tramosDe(f);
      out.push({ fecha: f, corto: corto(f), largo: largo(f), hoy: i === 0, abierto: t.length > 0, tramos: t });
    }
    return out;
  }
  function textoHorario(f) {
    var t = tramosDe(f);
    if (!t.length) return FESTIVOS[f] ? 'cerrado por festivo (' + FESTIVOS[f] + ')' : 'cerrado';
    return 'abierto ' + t.map(function (x) { return 'de ' + hhmm(x[0]) + ' a ' + hhmm(x[1]); }).join(' y ');
  }

  return { HORARIO: HORARIO, FESTIVOS: FESTIVOS, tramosDe: tramosDe, SALAS: SALAS, hhmm: hhmm, aMin: aMin, sumaDias: sumaDias, diaSemana: diaSemana, largo: largo, corto: corto,
    ahoraMadrid: ahoraMadrid, base: base, citasDia: citasDia, libre: libre, intervalos: intervalos, proponer: proponer, dias: dias, textoHorario: textoHorario };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = MOTOR;
