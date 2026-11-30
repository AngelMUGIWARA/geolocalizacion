/* =========================================================================
   PWA Geolocalización Consciente — app.js
   100% JavaScript Vanilla.
   Asincronía SOLO con new Promise / .then() / .catch().
   PROHIBIDO: async/await y librerías externas.

   Consuma geo-helper.js (cargado ANTES en el index.html) sin conocer
   los detalles internos de navigator.geolocation.
   ========================================================================= */

/* -------------------------------------------------------------------------
   1. REGISTRO DEL SERVICE WORKER (ruta relativa para GitHub Pages)
   ------------------------------------------------------------------------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker
      .register('./sw.js')
      .then(function (registro) {
        console.log('[SW] Service Worker registrado. Scope:', registro.scope);
      })
      .catch(function (error) {
        console.error('[SW] Error al registrar el Service Worker:', error);
      });
  });
}

/* -------------------------------------------------------------------------
   2. REFERENCIAS AL DOM
   ------------------------------------------------------------------------- */
const btnAdjuntar = document.getElementById('btn-adjuntar-ubicacion');
const btnSucursales = document.getElementById('btn-sucursales');
const avisoGeo = document.getElementById('aviso-geo');
const btnConfirmarGeo = document.getElementById('btn-confirmar-geo');
const btnCancelarGeo = document.getElementById('btn-cancelar-geo');
const resultadoGeo = document.getElementById('resultado-geo');
const etiquetaPrecision = document.getElementById('etiqueta-precision');
const planB = document.getElementById('plan-b');
const planBMotivo = document.getElementById('plan-b-motivo');
const selectZona = document.getElementById('select-zona');
const inputDireccion = document.getElementById('input-direccion');
const btnGuardarZona = document.getElementById('btn-guardar-zona');
const mensajeZona = document.getElementById('mensaje-zona');

function actualizarMensajeEstado(texto) {
  document.getElementById('mensaje-estado').textContent = texto;
}

function mostrarCargando(texto) {
  btnAdjuntar.disabled = true;
  btnSucursales.disabled = true;
  actualizarMensajeEstado(texto);
}

function ocultarCargando() {
  btnAdjuntar.disabled = false;
  btnSucursales.disabled = false;
}

function mostrarMensajeError(texto) {
  const elemento = document.getElementById('mensaje-estado');
  elemento.textContent = texto;
  elemento.className = 'estado error';
}

function restaurarClaseMensaje() {
  document.getElementById('mensaje-estado').className = 'estado';
}

/* -------------------------------------------------------------------------
   3. INDICADOR DE CALIDAD DE SEÑAL (coords.accuracy)
      < 30 metros  → "Precisión GPS Alta"
      >= 30 metros → "Ubicación Aproximada (Wi-Fi / IP)"
   ------------------------------------------------------------------------- */
function renderizarResultadoUbicacion(ubicacion) {
  const esPrecisionAlta = ubicacion.precisionMetros < 30;

  etiquetaPrecision.textContent = esPrecisionAlta
    ? 'Precisión GPS Alta'
    : 'Ubicación Aproximada (Wi-Fi / IP)';
  etiquetaPrecision.className = 'etiqueta ' + (esPrecisionAlta ? 'alta' : 'aproximada');

  document.getElementById('dato-latitud').textContent = ubicacion.latitud.toFixed(5);
  document.getElementById('dato-longitud').textContent = ubicacion.longitud.toFixed(5);
  document.getElementById('dato-precision').textContent = '± ' + ubicacion.precisionMetros + ' m';
  document.getElementById('dato-timestamp').textContent = new Date(
    ubicacion.timestamp
  ).toLocaleString();

  resultadoGeo.hidden = false;
}

/* -------------------------------------------------------------------------
   4. PLAN B OBLIGATORIO: habilitar el selector manual de zona
      Nunca dejamos al usuario bloqueado (permiso denegado, TIMEOUT, sin GPS).
   ------------------------------------------------------------------------- */
function habilitarSelectorManualZona(motivo) {
  planB.hidden = false;
  if (motivo) {
    planBMotivo.textContent = motivo + ' Elige tu zona o escribe tu dirección para continuar.';
  }
  planB.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* -------------------------------------------------------------------------
   5. CONSUMO DEL HELPER (Fragmento C, ejemplo 1)
      Lectura única al enviar/adjuntar un reporte técnico.
   ------------------------------------------------------------------------- */
function enviarReporteConUbicacion() {
  mostrarCargando('Obteniendo coordenadas...');
  restaurarClaseMensaje();

  return obtenerUbicacionActual({ enableHighAccuracy: true, timeout: 7000 })
    .then(function (ubicacion) {
      const paqueteCompleto = Object.assign(
        { tipo: 'reporte-tecnico' },
        { coordenadas: ubicacion }
      );
      console.log('[Geo] Paquete listo para enviar o encolar en IndexedDB:', paqueteCompleto);
      renderizarResultadoUbicacion(ubicacion);
      actualizarMensajeEstado('Ubicación adjuntada al reporte (± ' + ubicacion.precisionMetros + ' m).');
    })
    .catch(function (error) {
      console.warn('[Geo] Fallback activado:', error.message);
      mostrarMensajeError(error.message);
      habilitarSelectorManualZona(error.message); // Plan B sin bloquear al usuario
    })
    .then(function () {
      ocultarCargando();
    });
}

/* -------------------------------------------------------------------------
   6. CONSUMO DEL HELPER (Fragmento C, ejemplo 2)
      Lectura rápida de BAJA precisión para filtrar sucursales cercanas.
   ------------------------------------------------------------------------- */
function buscarSucursalesCercanas() {
  mostrarCargando('Buscando sucursales con lectura rápida...');
  restaurarClaseMensaje();

  return obtenerUbicacionActual({
    enableHighAccuracy: false,
    maximumAge: 60000,
    timeout: 6000
  })
    .then(function (ubicacion) {
      console.log(
        '[Geo] Filtrando sucursales cerca de ' + ubicacion.latitud + ', ' + ubicacion.longitud
      );
      renderizarResultadoUbicacion(ubicacion);
      actualizarMensajeEstado(
        'Lectura rápida lista. Consulta la consola para ver el filtro de sucursales.'
      );
    })
    .catch(function (error) {
      console.warn('[Geo] Fallback activado:', error.message);
      mostrarMensajeError(error.message);
      habilitarSelectorManualZona(error.message);
    })
    .then(function () {
      ocultarCargando();
    });
}

/* -------------------------------------------------------------------------
   7. FLUJO DE PRE-PERMISO (Desafío de Ensamblado)
      Todo nace del clic del usuario (regla de gesto en iOS/WebKit).
   ------------------------------------------------------------------------- */
btnAdjuntar.addEventListener('click', function () {
  restaurarClaseMensaje();
  actualizarMensajeEstado('Consultando el estado previo del permiso...');

  consultarEstadoPermisoGeo()
    .then(function (estado) {
      console.log('[Geo] Estado del permiso:', estado);

      if (estado === 'granted') {
        // Ya fue concedido antes: lectura directa, sin tarjeta
        return enviarReporteConUbicacion();
      }

      if (estado === 'denied') {
        // El usuario lo bloqueó antes: JS no puede reabrir el diálogo nativo
        mostrarMensajeError('Permiso de ubicación denegado anteriormente.');
        habilitarSelectorManualZona('Permiso de ubicación denegado anteriormente.');
        return;
      }

      // 'prompt' (o estado desconocido): tarjeta de pre-permiso contextual.
      // Aquí AÚN no se invoca navigator.geolocation.
      avisoGeo.hidden = false;
      actualizarMensajeEstado('Esperando tu decisión en la tarjeta de pre-permiso.');
    })
    .catch(function (error) {
      console.error('[Geo] Error al consultar el permiso:', error);
      mostrarMensajeError('No se pudo consultar el permiso de ubicación.');
      habilitarSelectorManualZona('No se pudo consultar el permiso de ubicación.');
    });
});

/* Paso 2 del flujo ético: el usuario confirma → AHORA sí se lee la posición.
   Se ejecuta dentro del handler de click: gesto de usuario directo (iOS). */
btnConfirmarGeo.addEventListener('click', function () {
  avisoGeo.hidden = true;
  enviarReporteConUbicacion();
});

/* El usuario se arrepiente: nunca se llega a invocar getCurrentPosition() */
btnCancelarGeo.addEventListener('click', function () {
  avisoGeo.hidden = true;
  actualizarMensajeEstado('Solicitud cancelada: no se leyó ninguna coordenada.');
});

/* Segundo consumidor del mismo módulo reutilizable */
btnSucursales.addEventListener('click', function () {
  buscarSucursalesCercanas();
});

/* -------------------------------------------------------------------------
   8. PLAN B: captura manual de zona / dirección
   ------------------------------------------------------------------------- */
btnGuardarZona.addEventListener('click', function () {
  const zona = selectZona.value;
  const direccion = inputDireccion.value.trim();

  mensajeZona.className = 'estado';

  if (!zona && !direccion) {
    mensajeZona.textContent = 'Selecciona una zona o escribe una dirección para continuar.';
    mensajeZona.className = 'estado error';
    return;
  }

  const ubicacionManual = {
    zona: zona || 'Sin zona',
    direccion: direccion || 'Sin dirección',
    origen: 'manual'
  };

  console.log('[Geo] Reporte guardado con ubicación manual:', ubicacionManual);
  mensajeZona.textContent =
    'Reporte guardado con ubicación manual: ' +
    ubicacionManual.zona +
    (direccion ? ' — ' + direccion : '') +
    '.';
  mensajeZona.className = 'estado ok';
});
