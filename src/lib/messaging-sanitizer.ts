/**
 * Sanitizador de Copy para Mensajería Instantánea (WhatsApp, Instagram, Messenger).
 *
 * Convierte respuestas de modelos de lenguaje en micro-copys limpios,
 * eliminando tablas Markdown no soportadas, títulos '#' y separadores,
 * asegurando un formato directo y legible en dispositivos móviles.
 */

export function sanitizeMessagingText(text: string): string {
  if (!text) return "";
  let s = text.trim();

  // 1. Convertir tablas Markdown a listas de viñetas legibles
  const lines = s.split("\n");
  const processedLines: string[] = [];
  let inTable = false;
  let headers: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      // Línea divisoria tipo |---|---|
      if (/^\|[\s\-:|]+\|$/.test(trimmed)) {
        continue;
      }
      const cells = trimmed
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);

      if (!inTable) {
        inTable = true;
        headers = cells;
      } else {
        if (cells.length > 0) {
          if (headers.length === cells.length) {
            const desc = cells.map((c, i) => `${headers[i]}: ${c}`).join(" · ");
            processedLines.push(`• ${desc}`);
          } else {
            processedLines.push(`• ${cells.join(" - ")}`);
          }
        }
      }
    } else {
      inTable = false;
      headers = [];
      processedLines.push(line);
    }
  }
  s = processedLines.join("\n");

  // 2. Erradicar encabezados Markdown (#, ##, ###) y reemplazarlos por negrita limpia
  s = s.replace(/^[ \t]*#{1,6}\s*(.+)$/gm, "*$1*");

  // 2b. Convertir doble asterisco Markdown (**negrita**) a asterisco único de WhatsApp (*negrita*)
  s = s.replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, "*$1*");

  // 3. Eliminar líneas divisorias (---, ***, ___)
  s = s.replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, "");

  // 4. Limpiar saltos de línea triples o cuádruples
  s = s.replace(/\n{3,}/g, "\n\n");

  return s.trim();
}

/**
 * Detecta si el mensaje entrante expresa alta intención de compra, solicitud de
 * cotización masiva, presupuesto o lista de materiales no estándar.
 */
export function detectarAltaIntencionOCotizacion(text: string): {
  esAltaIntencion: boolean;
  motivo?: string;
  itemsDetectados?: string[];
} {
  if (!text) return { esAltaIntencion: false };
  const lower = text.toLowerCase();

  // Palabras clave de cotización y presupuesto
  const pideCotizacion =
    /cotiz(ar|aci[oó]n|ame|en)|presupuesto|precios? por mayor|al por mayor|mayoreo|pedido grande|cu[aá]nto (me )?(vale|sale|cuesta)/i.test(
      lower
    );

  // Detección de cantidades masivas o unidades técnicas (fontanería, construcción, etc.)
  const regexCantidades =
    /(\d+[\s\w]*\b(m|metros|tubos|tuber[ií]a|codos|v[aá]lvulas|unidades|piezas|bultos|rollos|kilos|libras|galones)\b)/gi;
  const matches = text.match(regexCantidades) || [];

  const tieneCantidadesMasivas = matches.length >= 2 || (matches.length >= 1 && pideCotizacion);

  if (pideCotizacion || tieneCantidadesMasivas) {
    return {
      esAltaIntencion: true,
      motivo: "solicitud_cotizacion_alta_intencion",
      itemsDetectados: matches.map((m) => m.trim()),
    };
  }

  return { esAltaIntencion: false };
}

/**
 * Datos clave extraídos de la conversación para auto-calificar al lead y
 * reflejar automáticamente el avance en el embudo y la ficha del contacto.
 */
export type DatosClaveCliente = {
  empresa?: string;
  direccion?: string;
  ciudad?: string;
  email?: string;
  volumen?: string[];
  presupuestoEstimadoCents?: number;
  tieneDatosClave: boolean;
};

/**
 * Extrae montos monetarios expresados en lenguaje natural colombiano o formato numérico.
 * Devuelve el monto en centavos enteros (para almacenar en lead.amountCents).
 */
export function estimarMontoEnCentavos(text: string): number | null {
  if (!text) return null;

  // 1. Detección de "X millones" (ej: "5 millones", "2.5 millones", "1 millón")
  const regexMillones = /(\d+(?:[.,]\d+)?)\s*(?:mill[oó]n(?:es)?)/i;
  const matchMillones = text.match(regexMillones);
  if (matchMillones && matchMillones[1]) {
    const cantidad = parseFloat(matchMillones[1].replace(",", "."));
    if (Number.isFinite(cantidad) && cantidad > 0) {
      return Math.round(cantidad * 1_000_000 * 100);
    }
  }

  // 2. Detección de "X mil" o "X k" (ej: "800 mil pesos", "500k")
  const regexMil = /(\d+(?:[.,]\d+)?)\s*(?:mil\b|k\b)/i;
  const matchMil = text.match(regexMil);
  if (matchMil && matchMil[1]) {
    const cantidad = parseFloat(matchMil[1].replace(",", "."));
    if (Number.isFinite(cantidad) && cantidad > 0) {
      return Math.round(cantidad * 1_000 * 100);
    }
  }

  // 3. Formato numérico explícito con signo de pesos o COP (ej: "$3.500.000", "COP 2.000.000", "$ 150000")
  const regexMonetario = /(?:\$|COP)\s*(\d{1,3}(?:\.\d{3})+|\d{4,9})/i;
  const matchMoneda = text.match(regexMonetario);
  if (matchMoneda && matchMoneda[1]) {
    const numLimpio = matchMoneda[1].replace(/\./g, "");
    const valor = parseInt(numLimpio, 10);
    if (Number.isFinite(valor) && valor > 0) {
      return valor * 100;
    }
  }

  return null;
}

/**
 * Analiza un mensaje del cliente y extrae de forma no invasiva entidades clave:
 * empresa, dirección, ciudad, correo electrónico, volumen de compra y presupuesto.
 */
export function extraerDatosClaveDeCliente(text: string): DatosClaveCliente {
  if (!text) return { tieneDatosClave: false };

  const datos: DatosClaveCliente = { tieneDatosClave: false };

  // 1. Correo electrónico
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/;
  const emailMatch = text.match(emailRegex);
  if (emailMatch) {
    datos.email = emailMatch[0].toLowerCase();
    datos.tieneDatosClave = true;
  }

  // 2. Empresa o negocio
  const empresaRegex =
    /(?:somos (?:de )?(?:la )?(?:empresa|ferreter[ií]a|constructora|negocio|taller|obra)\s+([A-Za-z0-9áéíóúñÁÉÍÓÚÑ\s&.-]{3,40})|(?:mi empresa es|de parte de|para la empresa|en el negocio)\s+([A-Za-z0-9áéíóúñÁÉÍÓÚÑ\s&.-]{3,40}))/i;
  const empresaMatch = text.match(empresaRegex);
  if (empresaMatch) {
    const rawEmpresa = (empresaMatch[1] || empresaMatch[2])?.trim();
    if (rawEmpresa && !/^(un|una|el|la|mi|tu)\b/i.test(rawEmpresa)) {
      datos.empresa = rawEmpresa.replace(/[.,;]$/, "");
      datos.tieneDatosClave = true;
    }
  }

  // 3. Ciudad colombiana conocida
  const ciudadesRegex =
    /\b(Bogot[aá]|Medell[ií]n|Cali|Barranquilla|Cartagena|Bucaramanga|Pereira|Manizales|Ibagu[eé]|Villavicencio|Santa Marta|C[uú]cuta|Soacha|Pasto|Monter[ií]a|Neiva|Armenia|Popay[aá]n|Valledupar|Tunja|Rionegro|Envigado)\b/i;
  const ciudadMatch = text.match(ciudadesRegex);
  if (ciudadMatch) {
    datos.ciudad = ciudadMatch[0];
    datos.tieneDatosClave = true;
  }

  // 4. Dirección o ubicación de entrega
  const direccionRegex =
    /(?:(?:direcci[oó]n(?:\s+es)?|enviar a|entregar en)\s+([A-Za-z0-9áéíóúñÁÉÍÓÚÑ\s#\-\.]{5,50})|(?:calle|cra|carrera|cll|diagonal|transversal|av|avenida)\s+\d+[\w\s#\-]{2,35})/i;
  const direccionMatch = text.match(direccionRegex);
  if (direccionMatch) {
    const rawDir = (direccionMatch[1] || direccionMatch[0]).trim();
    datos.direccion = rawDir.replace(/[.,;]$/, "");
    datos.tieneDatosClave = true;
  }

  // 5. Volumen / Items técnicos detectados
  const intencion = detectarAltaIntencionOCotizacion(text);
  if (intencion.itemsDetectados && intencion.itemsDetectados.length > 0) {
    datos.volumen = intencion.itemsDetectados;
    datos.tieneDatosClave = true;
  }

  // 6. Presupuesto estimado
  const monto = estimarMontoEnCentavos(text);
  if (monto !== null) {
    datos.presupuestoEstimadoCents = monto;
    datos.tieneDatosClave = true;
  }

  return datos;
}

