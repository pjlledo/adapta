// Tests del motor de composición (apartado 13 de la SPEC).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { componer, resolver, rellenarPlantilla } from '../src/engine/index.ts';
import type { Config } from '../src/engine/index.ts';
import { cargarDatos, config, comprobarPrompt } from './ayuda.ts';

const datos = cargarDatos();

// Combinaciones exigidas: los tres niveles, perfil único, cuatro perfiles, ACIS, Infantil,
// altas capacidades más dislexia, foto frente a PDF y texto pegado en Experto.
const combinaciones: Record<string, Partial<Config>> = {
  'Básico sin perfiles (valores iniciales)': {},
  'Básico, grupo DUA, ficha, sin curso': { tipo_material: 'ficha' },
  'Básico, perfil único (dislexia), examen de 3.º': { adaptacion: 'alumno', tipo_material: 'prueba_escrita', curso: 'pri_3', perfiles: ['dislexia'] },
  'Básico, altas capacidades más dislexia': { adaptacion: 'alumno', curso: 'pri_5', perfiles: ['altas_capacidades', 'dislexia'] },
  'Básico, Infantil, consignas para TEA': { adaptacion: 'alumno', tipo_material: 'consignas_aula', curso: 'inf_4', perfiles: ['tea'] },
  'Básico, foto o escaneo': { curso: 'pri_2', perfiles: ['tdah'], campos: { tipo_archivo: 'foto' } },
  'Básico, PDF digital': { curso: 'pri_2', perfiles: ['tdah'], campos: { tipo_archivo: 'digital' } },
  'Avanzado, grupo con cuatro perfiles': {
    nivel: 'avanzado', tipo_material: 'situacion_aprendizaje', curso: 'pri_4',
    perfiles: ['dislexia', 'tdah', 'incorporacion_tardia', 'altas_capacidades'],
    campos: { area: 'pri_medio', contexto_grupo: 'Grupo de 22, trabajan por rincones.', lengua_materna: 'árabe', lengua_documento: 'valenciano' },
  },
  'Avanzado, ACIS con nivel de referencia': {
    nivel: 'avanzado', adaptacion: 'acis', tipo_material: 'prueba_escrita', curso: 'pri_6', perfiles: ['discapacidad_intelectual'],
    variables: { mantener_criterios: false },
    campos: { nivel_referencia: 'pri_2', area: 'pri_matematicas', criterios: 'Resolver problemas de suma y resta con apoyo visual.' },
    salidas: { tabla_cambios: true, guia_docente: true, solucionario: true }, formato: 'pdf',
  },
  'Avanzado, medidas desmarcadas a mano y formato en la respuesta': {
    nivel: 'avanzado', adaptacion: 'alumno', curso: 'pri_1', perfiles: ['discalculia'],
    variables: { apoyos_visuales: false, ejemplo_resuelto: false, glosario: true },
    campos: { area: 'otra', area_texto: 'Proyecto de centro', partes_no_modificables: 'los enunciados de los problemas', ejercicios_omitibles: 'el 4 y el 5', num_paginas: '2 páginas', imagenes_importantes: true },
    salidas: { resumen_cambios: false, rubrica: true }, formato: 'en_respuesta',
  },
  'Experto, todo activado': {
    nivel: 'experto', adaptacion: 'alumno', tipo_material: 'prueba_escrita', curso: 'pri_5',
    perfiles: ['discapacidad_visual', 'ansiedad', 'personalizado'], perfil_personalizado: 'Se fatiga con facilidad por la tarde.',
    variables: {
      dividir_bloques: 3, conectar_intereses: 'dinosaurios y fútbol', materiales_apoyo: ['calculadora', 'diccionario'],
      tiempo_adicional: '25', max_items: 8, extension_maxima: 4, maq_fuente: 'opendyslexic', maq_espacio_respuesta: 'pauta',
      version_oral: true, cooperativo_roles: true, guion_lectura_voz_alta: true,
    },
    campos: { area: 'pri_castellano', idioma_respuesta: 'valenciano', duracion: 'una sesión de 45 minutos' },
    salidas: { multinivel: true, guia_docente: true },
  },
  'Experto, texto pegado en lugar de adjunto': {
    nivel: 'experto', curso: 'pri_3', perfiles: ['tdl'],
    campos: { texto_pegado: 'Ejercicio 1. Lee el texto y responde.\nEjercicio 2. Escribe tres frases.' },
  },
  'Experto, instrumento de evaluación en 1.er ciclo': { nivel: 'experto', adaptacion: 'alumno', tipo_material: 'instrumento_evaluacion', curso: 'pri_1', perfiles: ['conducta', 'desventaja_socioeducativa'] },
};

for (const [nombre, cambios] of Object.entries(combinaciones)) {
  test(`prompt coherente: ${nombre}`, () => comprobarPrompt(componer(config(datos, cambios), datos)));
}

test('todos los presets, en los tres niveles, dan un prompt coherente', () => {
  for (const preset of datos.presets) {
    for (const nivel of datos.niveles) {
      comprobarPrompt(componer(config(datos, { ...preset.config, variables: {}, salidas: {}, nivel: nivel.id }), datos));
    }
  }
});

test('cada perfil por separado, y todos a la vez, dan un prompt coherente', () => {
  const ids = datos.perfiles.perfiles.map((p) => p.id);
  for (const id of ids) {
    comprobarPrompt(componer(config(datos, { nivel: 'experto', adaptacion: 'alumno', tipo_material: 'prueba_escrita', curso: 'pri_4', perfiles: [id], perfil_personalizado: 'Barreras de ejemplo.' }), datos));
  }
  comprobarPrompt(componer(config(datos, { nivel: 'experto', tipo_material: 'prueba_escrita', curso: 'pri_4', perfiles: ids, perfil_personalizado: 'Barreras de ejemplo.' }), datos));
});

test('todas las medidas activadas a la vez dan un prompt coherente', () => {
  const variables: Config['variables'] = {};
  for (const v of datos.variables) {
    if (v.tipo_control === 'checkbox') variables[v.id] = true;
    else if (v.tipo_control === 'select') variables[v.id] = v.opciones![v.opciones!.length - 1].valor;
    else if (v.tipo_control === 'multiselect') variables[v.id] = v.opciones!.map((o) => o.valor);
    else if (v.tipo_control === 'number') variables[v.id] = v.minimo ?? 2;
    else variables[v.id] = 'los animales';
  }
  const prompt = componer(config(datos, { nivel: 'experto', adaptacion: 'alumno', tipo_material: 'prueba_escrita', curso: 'pri_6', variables }), datos);
  comprobarPrompt(prompt);
  // De dos medidas incompatibles solo queda una.
  assert.ok(!(prompt.includes('equipo cooperativo') && prompt.includes('versión oral equivalente')));
});

test('el nivel Básico produce un prompt completo con decisiones automáticas', () => {
  const prompt = componer(config(datos, { adaptacion: 'alumno', tipo_material: 'prueba_escrita', curso: 'pri_3', perfiles: ['dislexia'] }), datos);
  for (const seccion of ['LO QUE NO PUEDE CAMBIAR', 'ALUMNADO', 'MEDIDAS IMPRESCINDIBLES', 'OTRAS MEDIDAS, DONDE ENCAJEN', 'EVITA', 'EJEMPLO DEL NIVEL DE DETALLE', 'ENTREGA', 'REGLAS']) {
    assert.ok(prompt.includes(`\n${seccion}\n`), `falta la sección ${seccion}`);
  }
  assert.match(prompt, /una prueba escrita, 3\.º de Educación Primaria/);
  assert.match(prompt, /medida de nivel III/);
  assert.match(prompt, /palabras clave/);                 // medida derivada del perfil
  assert.match(prompt, /cuerpo de letra ampliado/);       // medida de nivel Experto aplicada por el perfil
  assert.match(prompt, /dentro de tu respuesta, con formato/); // formato automático
  assert.doesNotMatch(prompt, /\.docx|inventes un enlace/);       // sin archivo, no hace falta la alternativa
  assert.match(prompt, /Mantén los criterios de evaluación/);
  assert.match(prompt, /no los reproduzcas y avísame/);   // instrucción de privacidad
  assert.doesNotMatch(prompt, /\nCONTEXTO\n|TEXTO DEL DOCUMENTO ORIGINAL|INFORMACIÓN SOBRE EL DOCUMENTO/);
  assert.doesNotMatch(prompt, /Identifica qué criterios/);           // ya lo cubre «Mantén los criterios»
});

test('las secciones vacías desaparecen y las imprescindibles van antes que el resto', () => {
  const sinNada = componer(config(datos, { adaptacion: 'alumno', tipo_material: 'instrumento_evaluacion' }), datos);
  assert.doesNotMatch(sinNada, /ALUMNADO|MEDIDAS IMPRESCINDIBLES|OTRAS MEDIDAS/);

  const prompt = componer(config(datos, { adaptacion: 'alumno', tipo_material: 'prueba_escrita', curso: 'pri_3', perfiles: ['tdah', 'altas_capacidades'] }), datos);
  const imprescindibles = prompt.indexOf('\nMEDIDAS IMPRESCINDIBLES\n');
  const otras = prompt.indexOf('\nOTRAS MEDIDAS, DONDE ENCAJEN\n');
  assert.ok(imprescindibles > 0 && otras > imprescindibles);
  // Las medidas que el perfil marca como clave van en la primera lista.
  const bloque = prompt.slice(imprescindibles, otras);
  assert.match(bloque, /lista de comprobación/);  // TDAH
  assert.match(bloque, /niveles de reto/);        // altas capacidades
});

test('nunca hay más imprescindibles de las permitidas y siempre hay alguna si hay medidas', () => {
  const max = datos.salidas.max_medidas_clave;
  const ids = datos.perfiles.perfiles.map((p) => p.id);
  const r = resolver(config(datos, { nivel: 'experto', adaptacion: 'alumno', tipo_material: 'prueba_escrita', perfiles: ids, perfil_personalizado: 'x' }), datos);
  assert.equal(r.clave.length, max);
  for (const id of r.clave) assert.ok(r.activas.includes(id));
  // Sin perfiles, en grupo, salen las del diseño DUA base.
  assert.deepEqual(resolver(config(datos, { tipo_material: 'ficha' }), datos).clave, ['consigna_por_frase', 'ejemplo_resuelto']);
  // Una medida imprescindible desmarcada a mano deja de serlo.
  const sinChecklist = resolver(config(datos, { nivel: 'avanzado', adaptacion: 'alumno', perfiles: ['tdah'], variables: { checklist_autorregulacion: false } }), datos);
  assert.ok(!sinChecklist.clave.includes('checklist_autorregulacion'));
  // Si nada está marcado como clave, se eligen las más sugeridas.
  const sinClave = resolver(config(datos, { adaptacion: 'alumno', tipo_material: 'ficha', perfiles: ['desventaja_socioeducativa'] }), datos);
  assert.ok(sinClave.clave.length > 0 && sinClave.clave.length <= 3);
});

test('el prompt pide un documento completo, sin preguntas y por partes si es largo', () => {
  for (const c of [{}, { nivel: 'experto' as const, adaptacion: 'alumno', perfiles: ['tea'], formato: 'docx' }]) {
    const prompt = componer(config(datos, c), datos);
    assert.match(prompt, /No me hagas preguntas ni pidas confirmación/);
    assert.match(prompt, /Escribe todos los ejercicios completos/);
    assert.match(prompt, /Escribe CONTINÚA para seguir/);
    assert.doesNotMatch(prompt, /pregúntamelo/);
  }
});

test('si se pide un archivo, se prohíbe inventar un enlace', () => {
  const prompt = componer(config(datos, { nivel: 'avanzado', formato: 'docx' }), datos);
  assert.match(prompt, /archivo de Word/);
  assert.match(prompt, /no lo describas ni inventes un enlace/);
});

test('los prompts habituales son más cortos que con la plantilla anterior', () => {
  const palabras = (c: Partial<Config>) => componer(config(datos, c), datos).split(/\s+/).length;
  // Valores de referencia de la plantilla anterior: 1022 y 872 palabras.
  assert.ok(palabras({ tipo_material: 'ficha', curso: 'pri_4', perfiles: ['tdah', 'dislexia'] }) < 1000);
  assert.ok(palabras({ adaptacion: 'alumno', tipo_material: 'prueba_escrita', curso: 'pri_3', perfiles: ['dislexia'] }) < 850);
});

test('las estrategias y las medidas de varios perfiles se fusionan sin duplicados', () => {
  const r = resolver(config(datos, { nivel: 'avanzado', adaptacion: 'alumno', curso: 'pri_3', perfiles: ['dislexia', 'discapacidad_visual', 'discapacidad_motora'] }), datos);
  assert.equal(r.variables.tipografia, 'macrotipo');                                                     // gana el tamaño mayor
  assert.deepEqual(r.variables.formatos_respuesta, ['oral', 'seleccion_multiple', 'unir', 'digital']);   // unión en el orden del catálogo
  assert.deepEqual(r.sugerencias.reducir_escritura.origenes.length, 2);                                  // sugerida por dos perfiles
  const prompt = componer(config(datos, { adaptacion: 'alumno', curso: 'pri_3', perfiles: ['dislexia', 'tea'] }), datos);
  assert.equal(prompt.split('una sola consigna por frase').length - 1, 1);
});

test('foto o escaneo añade la instrucción de transcribir; el PDF digital no', () => {
  const foto = componer(config(datos, { campos: { tipo_archivo: 'foto' } }), datos);
  const pdf = componer(config(datos, { campos: { tipo_archivo: 'digital' } }), datos);
  assert.match(foto, /de Educación Primaria\.|sin adaptar: .*\.\nEs una foto o un escaneo/);
  assert.match(foto, /\nEs una foto o un escaneo: transcribe/);
  assert.doesNotMatch(pdf, /Es una foto o un escaneo/);
});

test('el texto pegado solo se usa en Experto y cambia la referencia al documento', () => {
  const campos = { texto_pegado: 'Ejercicio 1. Suma 2 + 2.' };
  const experto = componer(config(datos, { nivel: 'experto', campos }), datos);
  assert.match(experto, /Al final de este mensaje te pego el texto/);
  assert.match(experto, /TEXTO DEL DOCUMENTO ORIGINAL\nEjercicio 1\. Suma 2 \+ 2\./);
  const avanzado = componer(config(datos, { nivel: 'avanzado', campos }), datos);
  assert.match(avanzado, /Te adjunto un documento original/);
  assert.doesNotMatch(avanzado, /Ejercicio 1/);
});

test('ACIS: usa el nivel de referencia y permite ajustar criterios; fuera de ACIS no', () => {
  const base: Partial<Config> = { nivel: 'avanzado', adaptacion: 'acis', curso: 'pri_6', variables: { mantener_criterios: false }, campos: { nivel_referencia: 'pri_2' } };
  const acis = componer(config(datos, base), datos);
  assert.match(acis, /nivel de referencia curricular es 2\.º de Educación Primaria/);
  assert.match(acis, /Ajusta los criterios de evaluación/);
  assert.doesNotMatch(acis, /Mantén los criterios/);
  const alumno = componer(config(datos, { ...base, adaptacion: 'alumno' }), datos);
  assert.match(alumno, /Mantén los criterios de evaluación/);
});

test('el texto del docente se inserta tal cual, aunque parezca un marcador', () => {
  const prompt = componer(config(datos, { nivel: 'avanzado', campos: { contexto_grupo: 'Usan llaves {{valor}} en clase' } }), datos);
  assert.match(prompt, /Contexto del grupo: Usan llaves \{\{valor\}\} en clase/);
});

test('rellenarPlantilla omite líneas, subtítulos y secciones sin contenido', () => {
  const plantilla = 'UNO\n{{a}}\n\nDOS\nGrupo A:\n{{b}}\nGrupo B:\n{{c}}\n\nTRES\nTexto {{d}} fijo.\n';
  assert.equal(rellenarPlantilla(plantilla, { c: '- x', d: '' }), 'DOS\nGrupo B:\n- x\n\nTRES\nTexto fijo.\n');
});
