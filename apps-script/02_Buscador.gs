/**
 * Buscador de subvenciones.
 *
 * Consulta la Base de Datos Nacional de Subvenciones (BDNS, infosubvenciones.es),
 * se queda con lo que puede interesar a una explotación agrícola y a una
 * comercializadora de Tenerife y lo clasifica por temas.
 *
 * Este archivo no depende de Google: se puede probar en un ordenador con
 * tools/probar-buscador.js. En Google Apps Script usa UrlFetchApp (ver 04_Ayudas.gs).
 */

var BDNS_API = 'https://www.infosubvenciones.es/bdnstrans/api';
var BDNS_WEB = 'https://www.infosubvenciones.es/bdnstrans/GE/es/convocatorias/';

// Regiones de la BDNS: 78 = Canarias, 86 = Tenerife.
var REGIONES_PROPIAS = [78, 86];

// Organismos locales que nos tocan (el resto de ayuntamientos son para sus vecinos).
var LOCALES_PROPIOS = ['CABILDO INSULAR DE TENERIFE', 'ARICO', 'GRANADILLA DE ABONA', 'SANTA CRUZ DE TENERIFE'];

// Temas. Cada palabra se busca sin tildes y en minúsculas dentro del título.
var TEMAS = {
  'RIEGO': ['riego', 'regadi', 'hidric', 'desalaci', 'balsa', 'estanque', 'agua de riego', 'pozos', 'galerias de agua', 'sobrecoste agua'],
  'INVERNADERO': ['invernadero', 'cultivo protegido', 'cultivos protegidos', 'malla'],
  'MAQUINARIA': ['maquinaria', 'tractor', 'equipos agricolas', 'renovacion del parque'],
  'ENERGÍA': ['fotovolta', 'solar', 'renovable', 'autoconsumo', 'almacenamiento energ', 'bateria', 'eficiencia energetica', 'energia'],
  'DIGITALIZACIÓN': ['digitaliz', 'kit digital', 'tecnologi', 'innovacion', 'ciberseg', 'agricultura de precision', 'tic '],
  'CONTRATACIÓN': ['contratacion', 'empleo', 'desemplead', 'insercion laboral', 'trabajadores'],
  'EXPORTACIÓN': ['exportaci', 'internacionaliz', 'comercio exterior', 'mercados exteriores'],
  'AGRÍCOLA': ['agrari', 'agricol', 'agricult', 'explotacion', 'hortaliz', 'hortofrut', 'fruta', 'agroalimentari',
               'posei', 'desarrollo rural', 'feader', 'pepac', 'productores', 'comercializacion', 'cooperativ',
               'seguros agrarios', 'jovenes agricultores', 'sector primario', 'platano', 'tomate', 'papa'],
  'EMPRESAS': ['pyme', 'pymes', 'empresas', 'autonom', 'emprend', 'industria', 'comercio minorista']
};

// Si el título tiene alguna de estas palabras, no nos interesa.
var EXCLUIR = ['nominativa', 'olimpiada', 'universidad', 'museo', 'cultural', 'deport', 'festej', 'fiesta',
  'becas', 'estudiantes', 'alumnado', 'vivienda', 'alquiler', 'patrimonio historico', 'pesca', 'acuicultura',
  'ganaderia', 'ganadero', 'ong', 'cooperacion internacional', 'humanitari', 'asociacion', 'federacion',
  'premio', 'congreso', 'galerias de arte', 'doctores', 'doctoras', 'jornadas', 'catedra', 'convenio', 'transporte de viajeros', 'descuento del',
  'colegio', 'centro educativo', 'vicerrector', 'predoctoral', 'erasmus', 'ceuta', 'melilla', 'marruecos', 'parroquia', 'comedor', 'emergencia social', 'dependencia', 'discapacidad'];

// Palabras de búsqueda para las ayudas estatales (en Canarias se revisa todo).
var BUSQUEDAS_ESTADO = ['agricola', 'agrario', 'agricultores', 'riego', 'regadio', 'invernadero', 'maquinaria agricola',
  'explotaciones agrarias', 'hortofruticola', 'agroalimentaria', 'fotovoltaica', 'autoconsumo', 'almacenamiento energetico',
  'digitalizacion pymes', 'kit digital', 'contratacion', 'exportacion', 'internacionalizacion', 'seguros agrarios'];

function sinTildes_(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Devuelve los temas que aparecen en un texto. */
function temasDe_(texto) {
  var t = ' ' + sinTildes_(texto) + ' ';
  var out = [];
  Object.keys(TEMAS).forEach(function (tema) {
    if (TEMAS[tema].some(function (p) { return t.indexOf(p) >= 0; })) out.push(tema);
  });
  return out;
}

function excluido_(texto) {
  var t = ' ' + sinTildes_(texto) + ' ';
  return EXCLUIR.some(function (p) { return t.indexOf(p) >= 0; });
}

/** ¿El organismo nos toca? Estado, Canarias, o local propio. */
function organoPropio_(c) {
  var n1 = String(c.nivel1 || '').toUpperCase();
  var n2 = String(c.nivel2 || '').toUpperCase();
  if (n1 === 'ESTADO') return true;
  // OTROS = cámaras de comercio, universidades, fundaciones... solo si son de Canarias o Tenerife.
  if (n1 === 'OTROS') return /TENERIFE|CANARIA/.test(n2 + ' ' + String(c.nivel3 || '').toUpperCase());
  if (n1 === 'AUTONOMICA') return n2 === 'CANARIAS';
  if (n1 === 'LOCAL') return LOCALES_PROPIOS.some(function (l) { return n2.indexOf(l) >= 0; });
  return false;
}

function fechaBdns_(d) { // Date -> dd/mm/aaaa
  return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
}

/** Busca convocatorias publicadas desde `desde` (Date). `http(url)` devuelve el JSON. */
function buscarListado_(http, desde) {
  var vistos = {};
  var lista = [];
  function anadir(arr) {
    arr.forEach(function (c) {
      if (vistos[c.numeroConvocatoria]) return;
      vistos[c.numeroConvocatoria] = true;
      lista.push(c);
    });
  }
  function paginas(params) {
    for (var p = 0; p < 10; p++) {
      var url = BDNS_API + '/convocatorias/busqueda?vpd=GE&pageSize=50&order=fechaRecepcion&direccion=desc&page=' + p +
        '&fechaDesde=' + encodeURIComponent(fechaBdns_(desde)) + params;
      var r = http(url);
      if (!r || !r.content) break;
      anadir(r.content);
      if (r.last || r.content.length < 50) break;
    }
  }
  REGIONES_PROPIAS.forEach(function (reg) { paginas('&regiones=' + reg); });
  BUSQUEDAS_ESTADO.forEach(function (q) { paginas('&descripcion=' + encodeURIComponent(q)); });
  return lista;
}

/** Primer filtro, solo con el título y el organismo. */
function preseleccionar_(lista) {
  return lista.filter(function (c) {
    if (!organoPropio_(c)) return false;
    if (excluido_(c.descripcion)) return false;
    var temas = temasDe_(c.descripcion);
    // Hace falta algún tema concreto; "EMPRESAS" solo vale si viene de Canarias/Tenerife.
    var concretos = temas.filter(function (t) { return t !== 'EMPRESAS'; });
    if (concretos.length) return true;
    return temas.length > 0 && String(c.nivel1).toUpperCase() !== 'ESTADO';
  });
}

/**
 * Mira la ficha completa y decide si encaja.
 * ENCAJA: abierta o por abrir, concurrencia, para empresas.
 * REVISAR: falta algún dato (sin fechas, tipo dudoso).
 * NO: concesión directa, ya cerrada o solo para particulares/entidades sin actividad.
 */
function evaluar_(c, ficha, hoy) {
  var motivos = [];
  var tipo = String(ficha.tipoConvocatoria || '');
  var benef = (ficha.tiposBeneficiarios || []).map(function (b) { return String(b.descripcion || '').toUpperCase(); });
  var fin = ficha.fechaFinSolicitud ? new Date(ficha.fechaFinSolicitud + 'T23:59:59') : null;
  var resultado = 'ENCAJA';

  var directa = /concesi[oó]n directa/i.test(tipo);
  var paraEmpresas = benef.length === 0 || benef.some(function (b) {
    return b.indexOf('PYME') >= 0 || b.indexOf('GRAN EMPRESA') >= 0 ||
      (b.indexOf('QUE DESARROLLAN ACTIVIDAD') >= 0 && b.indexOf('NO DESARROLLAN') < 0);
  });
  var agricola = temasDe_(c.descripcion).indexOf('AGRÍCOLA') >= 0;
  if (directa && paraEmpresas && agricola) {
    // Ayudas al sector (gasóleo, fertilizantes...) que a veces se cobran sin pedirlas.
    resultado = 'REVISAR'; motivos.push('AYUDA DIRECTA AL SECTOR AGRÍCOLA: COMPROBAR SI SE COBRA DE OFICIO O HAY QUE PEDIRLA');
  } else if (directa) { resultado = 'NO'; motivos.push('CONCESIÓN DIRECTA A UNA ENTIDAD CONCRETA'); }
  if (fin && fin < hoy) { resultado = 'NO'; motivos.push('PLAZO CERRADO EL ' + ficha.fechaFinSolicitud.split('-').reverse().join('/')); }
  if (!paraEmpresas) { resultado = 'NO'; motivos.push('NO ES PARA EMPRESAS: ' + benef.join(', ')); }
  if (resultado !== 'NO') {
    if (!fin && !ficha.abierto) { resultado = 'REVISAR'; motivos.push('SIN FECHA DE PLAZO EN LA BDNS, MIRAR LAS BASES'); }
    var sectores = (ficha.sectores || []).map(function (s) { return s.codigo; });
    if (sectores.length && sectores.indexOf('A') < 0 && sectores.indexOf('G') < 0) {
      resultado = 'REVISAR'; motivos.push('SECTORES DE LA AYUDA: ' + (ficha.sectores || []).map(function (s) { return s.descripcion; }).join(', '));
    }
    if (ficha.abierto) motivos.unshift('ABIERTA AHORA');
    if (resultado === 'ENCAJA' && !motivos.length) motivos.push('ABIERTA O POR ABRIR, PARA EMPRESAS Y EN NUESTRA ZONA');
  }
  return {
    codigo: String(c.numeroConvocatoria),
    titulo: String(c.descripcion || '').trim(),
    organismo: [c.nivel2, c.nivel3].filter(Boolean).join(' · '),
    nivel: c.nivel1,
    publicada: c.fechaRecepcion,
    inicioPlazo: ficha.fechaInicioSolicitud || '',
    finPlazo: ficha.fechaFinSolicitud || '',
    textoPlazo: [ficha.textInicio, ficha.textFin].filter(Boolean).join(' / '),
    abierta: !!ficha.abierto,
    presupuesto: ficha.presupuestoTotal || '',
    beneficiarios: benef.join(', '),
    tipo: tipo,
    temas: temasDe_(c.descripcion + ' ' + (ficha.descripcionFinalidad || '')).join(', '),
    encaje: resultado,
    motivo: motivos.join('. '),
    urlBdns: BDNS_WEB + c.numeroConvocatoria,
    urlBases: ficha.urlBasesReguladoras || ''
  };
}

/** Búsqueda completa. Devuelve las convocatorias evaluadas (ENCAJA y REVISAR primero). */
function buscarSubvenciones_(http, desde, hoy, yaConocidas) {
  yaConocidas = yaConocidas || {};
  var candidatas = preseleccionar_(buscarListado_(http, desde)).filter(function (c) {
    return !yaConocidas[String(c.numeroConvocatoria)];
  });
  var out = [];
  candidatas.forEach(function (c) {
    var ficha = http(BDNS_API + '/convocatorias?vpd=GE&numConv=' + c.numeroConvocatoria) || {};
    out.push(evaluar_(c, ficha, hoy));
  });
  var orden = { 'ENCAJA': 0, 'REVISAR': 1, 'NO': 2 };
  out.sort(function (a, b) { return orden[a.encaje] - orden[b.encaje] || (a.publicada < b.publicada ? 1 : -1); });
  return out;
}

if (typeof module !== 'undefined') {
  module.exports = { buscarSubvenciones_: buscarSubvenciones_, temasDe_: temasDe_, excluido_: excluido_, evaluar_: evaluar_ };
}
