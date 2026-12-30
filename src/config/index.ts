export const config = {
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3002/api",
  /**
   * Bandera del módulo de fábrica: sección Fábrica del sidebar, app de la
   * tablet (`/fabrica`) y sus pantallas. Apagada salvo que valga "true"; el
   * Back lleva la suya (`FACTORY_MODULE_ENABLED`). Con fábrica apagada el
   * surtido entra a la sucursal con la entrada de surtido.
   */
  factoryModuleEnabled: process.env.NEXT_PUBLIC_FACTORY_MODULE_ENABLED === "true",
  /**
   * Bandera del módulo de franquicias: sección Franquicias del sidebar, sus
   * pantallas del panel y el portal (`/franquicia`). Apagada salvo que valga
   * "true"; el Back lleva la suya (`FRANCHISE_MODULE_ENABLED`).
   */
  franchiseModuleEnabled: process.env.NEXT_PUBLIC_FRANCHISE_MODULE_ENABLED === "true",
  /**
   * Bandera del módulo de rutas (`/dashboard/rutas`) y su enlace en el sidebar. Apagada
   * salvo que valga "true"; por ahora solo staging. El Back lleva la suya
   * (`ROUTES_MODULE_ENABLED`).
   */
  routesModuleEnabled: process.env.NEXT_PUBLIC_ROUTES_MODULE_ENABLED === "true",
  /**
   * Clave de Google Maps para el navegador. Es visible por diseño: en Google Cloud se
   * limita a nuestros dominios y a Maps JavaScript API. Vacía, Rutas usa OpenStreetMap.
   */
  googleMapsKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY?.trim() || "",
  /**
   * Instalador del Conector de impresión.
   *
   * Apunta a la última publicación del repo del conector: esa dirección no
   * cambia al sacar una versión nueva, así que una sucursal que la tenga
   * anotada siempre baja la actual. GitHub la sirve como archivo adjunto, que
   * es lo que hace que el navegador la descargue en vez de abrirla.
   */
  connectorInstallerUrl:
    process.env.NEXT_PUBLIC_CONNECTOR_INSTALLER_URL ||
    "https://github.com/glamourosoapp-source/conector-impresion/releases/latest/download/setup-conector-impresion.exe",
};
