/* =========================================================================
   PWA Geolocalización Consciente — geo-helper.js
   Módulo reutilizable de geolocalización en Vanilla JS.

   100% JavaScript Vanilla: sin librerías externas.
   PROHIBIDO: async/await. Toda la asincronía vive dentro de new Promise()
   y se consume con .then() / .catch() desde cualquier módulo de la PWA.

   Expone 3 funciones globales:
     - traducirErrorGeolocalizacion(error)
     - obtenerUbicacionActual(opcionesPersonalizadas)
     - consultarEstadoPermisoGeo()
   ========================================================================= */

/* -------------------------------------------------------------------------
   Traducción de los códigos numéricos nativos (1, 2, 3) a mensajes claros
   para que cualquier consumidor reciba siempre el mismo texto en español.
   ------------------------------------------------------------------------- */
function traducirErrorGeolocalizacion(error) {
  switch (error.code) {
    case 1: // error.PERMISSION_DENIED
      return 'Permiso de ubicación denegado. Puedes ingresar tu zona manualmente.';
    case 2: // error.POSITION_UNAVAILABLE
      return 'No fue posible determinar tu ubicación (señal GPS o Wi-Fi no disponible).';
    case 3: // error.TIMEOUT
      return 'Se agotó el tiempo de espera intentando obtener las coordenadas.';
    default:
      return 'Ocurrió un error inesperado al consultar la ubicación.';
  }
}

/* -------------------------------------------------------------------------
   Fragmento A: encapsulamiento promisificado de getCurrentPosition().

   Devuelve SIEMPRE la misma estructura normalizada:
     { latitud, longitud, precisionMetros, timestamp }

   Nota de plataforma:
   - enableHighAccuracy: true en laptops sin GPS no crea precisión satelital;
     solo fuerza un escaneo Wi-Fi más largo y puede terminar en TIMEOUT.
   - maximumAge permite reutilizar una lectura fresca del sistema operativo.
   ------------------------------------------------------------------------- */
function obtenerUbicacionActual(opcionesPersonalizadas) {
  const opciones = Object.assign(
    {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 30000 // Acepta una lectura reciente de hasta 30 segundos
    },
    opcionesPersonalizadas
  );

  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Este navegador no soporta la API de Geolocalización.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        resolve({
          latitud: posicion.coords.latitude,
          longitud: posicion.coords.longitude,
          precisionMetros: Math.round(posicion.coords.accuracy),
          timestamp: posicion.timestamp
        });
      },
      (error) => {
        reject(new Error(traducirErrorGeolocalizacion(error)));
      },
      opciones
    );
  });
}

/* -------------------------------------------------------------------------
   Fragmento B: inspección previa del estado del permiso con la Permissions API.

   Permite decidir (sin lanzar el diálogo nativo) si conviene:
     - 'granted' → leer directo,
     - 'prompt'  → mostrar la tarjeta de pre-permiso,
     - 'denied'  → habilitar el Plan B (selector manual).

   Se protege la llamada porque navegadores antiguos o entornos restringidos
   no soportan navigator.permissions de la misma manera.
   ------------------------------------------------------------------------- */
function consultarEstadoPermisoGeo() {
  if (!('permissions' in navigator)) {
    return Promise.resolve('prompt');
  }

  return navigator.permissions
    .query({ name: 'geolocation' })
    .then((resultado) => resultado.state) // 'granted', 'denied' o 'prompt'
    .catch(() => 'prompt');
}
