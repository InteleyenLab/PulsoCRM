/**
 * La marca PulsoCRM.
 *
 * Vive aquí, sin React, porque la usan dos mundos: los componentes (el trazo
 * del panel lateral y del login) y el servidor (el favicon generado que se
 * sirve como texto). Tener el dibujo en un solo sitio es lo que garantiza que
 * la pestaña y la barra lateral enseñen el MISMO símbolo de pulso.
 *
 * El trazo es una onda de pulso con remate cian. El cuerpo se pinta
 * con `currentColor` (así hereda el acento white-label); el remate es una
 * constante de marca y NO se recalcula con el acento: es lo que la hace
 * reconocible.
 */

/** Cuerpo de la onda de pulso: se pinta con el color del contexto. */
export const BRAND_MARK_BODY =
  "M2.5 13h4.2l2.3-6.5 3.6 11 2.4-5.5h2.2";

/** Remate corto, siempre cian. */
export const BRAND_MARK_TAIL = "M17.2 12h4.3";

export const BRAND_MARK_STROKE = 2.6;

/** Cian sobre fondos claros (texto azul al lado). */
export const BRAND_CYAN = "#00c6f5";

/** Cian sobre el mosaico azul: un punto más claro para que no se hunda. */
export const BRAND_CYAN_ON_TILE = "#3fdcff";

/**
 * ¿Esta instancia se llama PulsoCRM? Solo entonces se dibuja el logo oficial:
 * una agencia que rebautizó el CRM para su cliente no debe ver el símbolo de
 * otro producto en su barra lateral ni en su pestaña. El nombre por defecto es
 * "PulsoCRM", así que una instancia sin configurar la ve de inmediato.
 */
export function isPulsoName(name: string): boolean {
  return /^pulso(\s*crm)?$/i.test(name.trim());
}
