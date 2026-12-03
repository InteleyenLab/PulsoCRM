import { describe, expect, it } from "vitest";
import {
  detectarAltaIntencionOCotizacion,
  estimarMontoEnCentavos,
  extraerDatosClaveDeCliente,
  sanitizeMessagingText,
} from "@/lib/messaging-sanitizer";

describe("sanitizeMessagingText", () => {
  it("elimina encabezados markdown # y los pasa a negrita", () => {
    const raw = "### Cotización de Tubería\nAquí está el resumen.";
    const clean = sanitizeMessagingText(raw);
    expect(clean).toContain("*Cotización de Tubería*");
    expect(clean).not.toContain("###");
  });

  it("convierte tablas markdown a viñetas legibles", () => {
    const raw = `
| Producto | Cantidad |
|---|---|
| Tubería PVC 1/2 | 250m |
| Codos 90 | 400 |
`;
    const clean = sanitizeMessagingText(raw);
    expect(clean).toContain("• Producto: Tubería PVC 1/2 · Cantidad: 250m");
    expect(clean).toContain("• Producto: Codos 90 · Cantidad: 400");
    expect(clean).not.toContain("|---|---|");
  });

  it("elimina líneas divisorias ---", () => {
    const raw = "Párrafo 1\n---\nPárrafo 2";
    const clean = sanitizeMessagingText(raw);
    expect(clean).not.toContain("---");
    expect(clean).toContain("Párrafo 1\n\nPárrafo 2");
  });
});

describe("detectarAltaIntencionOCotizacion", () => {
  it("detecta pedido masivo de fontanería", () => {
    const msg = "Hola, necesito cotizar 250m de tubería, 400 codos y 40 válvulas";
    const res = detectarAltaIntencionOCotizacion(msg);
    expect(res.esAltaIntencion).toBe(true);
    expect(res.itemsDetectados?.length).toBeGreaterThan(0);
  });

  it("no dispara en saludos comunes", () => {
    const msg = "Hola buenos días, ¿cómo están?";
    const res = detectarAltaIntencionOCotizacion(msg);
    expect(res.esAltaIntencion).toBe(false);
  });
});

describe("extraerDatosClaveDeCliente", () => {
  it("extrae empresa, ciudad, email y volumen", () => {
    const msg =
      "Hola, somos de la empresa Constructora Andes en Medellín. Mi correo es compras@andes.co y requerimos 50 bultos de cemento y 20 tubos para entrega en calle 50 # 10-20. Presupuesto de 8 millones.";
    const datos = extraerDatosClaveDeCliente(msg);
    expect(datos.tieneDatosClave).toBe(true);
    expect(datos.empresa).toContain("Constructora Andes");
    expect(datos.ciudad?.toLowerCase()).toBe("medellín");
    expect(datos.email).toBe("compras@andes.co");
    expect(datos.direccion).toBeDefined();
    expect(datos.volumen?.length).toBeGreaterThan(0);
    expect(datos.presupuestoEstimadoCents).toBe(800_000_000); // 8 millones * 100 centavos
  });

  it("extrae montos numéricos en formato de moneda COP", () => {
    const msg = "Tenemos un presupuesto aproximado de $4.500.000 para esta compra";
    const cents = estimarMontoEnCentavos(msg);
    expect(cents).toBe(450_000_000);
  });
});

