// Pruebas del cálculo "tienda abierta / pausada". Correlas con: npm test
import { describe, expect, it } from "vitest";
import { prepareOrder } from "./order-logic";
import { seedProducts, seedSettings } from "./seed";
import {
  argentinaToIso,
  formatArgentina,
  isoToArgentinaInput,
  MAX_PAUSES,
  nextPause,
  storeStatus,
  validatePauses,
} from "./store-hours";

// "Ahora" fijo para que las pruebas no dependan del reloj: 5/12/2026 15:00 en Argentina (18:00 UTC)
const NOW = Date.parse("2026-12-05T18:00:00Z");
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();

const open = { storeOpen: true, pausedUntil: null, pauses: [] };

describe("storeStatus: pausa manual", () => {
  it("abierta por defecto", () => {
    expect(storeStatus(open, NOW)).toEqual({ open: true, reason: null, reopensAt: null });
  });

  it("pausada sin fecha: sigue pausada hasta que la reabras a mano", () => {
    expect(storeStatus({ ...open, storeOpen: false }, NOW)).toEqual({ open: false, reason: "manual", reopensAt: null });
    expect(storeStatus({ ...open, storeOpen: false }, NOW + 365 * 24 * 3_600_000).open).toBe(false);
  });

  it("pausada hasta una fecha: avisa cuándo se reabre y se reabre sola", () => {
    const s = { ...open, storeOpen: false, pausedUntil: at(2) };
    expect(storeStatus(s, NOW)).toEqual({ open: false, reason: "manual", reopensAt: at(2) });
    expect(storeStatus(s, NOW + 2 * 3_600_000 - 1).open).toBe(false); // un instante antes
    expect(storeStatus(s, NOW + 2 * 3_600_000).open).toBe(true); // justo en la fecha ya está abierta
    expect(storeStatus(s, NOW + 3 * 3_600_000).open).toBe(true);
  });

  it("una fecha de reapertura no afecta a una tienda abierta", () => {
    expect(storeStatus({ ...open, pausedUntil: at(5) }, NOW).open).toBe(true);
  });

  it("una fecha ilegible se trata como pausa sin fecha (ante la duda, cerrada)", () => {
    expect(storeStatus({ ...open, storeOpen: false, pausedUntil: "no es una fecha" }, NOW)).toEqual({
      open: false,
      reason: "manual",
      reopensAt: null,
    });
  });
});

describe("storeStatus: pausas programadas", () => {
  it("dentro de la pausa está pausada, y avisa cuándo termina", () => {
    const s = { ...open, pauses: [{ start: at(-1), end: at(3) }] };
    expect(storeStatus(s, NOW)).toEqual({ open: false, reason: "programada", reopensAt: at(3) });
  });

  it("el inicio cuenta como pausada y el fin ya como abierta", () => {
    const s = { ...open, pauses: [{ start: at(1), end: at(2) }] };
    expect(storeStatus(s, NOW + 1 * 3_600_000 - 1).open).toBe(true);
    expect(storeStatus(s, NOW + 1 * 3_600_000).open).toBe(false);
    expect(storeStatus(s, NOW + 2 * 3_600_000 - 1).open).toBe(false);
    expect(storeStatus(s, NOW + 2 * 3_600_000).open).toBe(true);
  });

  it("antes o después de la pausa está abierta", () => {
    const s = { ...open, pauses: [{ start: at(10), end: at(20) }, { start: at(-20), end: at(-10) }] };
    expect(storeStatus(s, NOW).open).toBe(true);
  });

  it("con varias pausas se respeta cualquiera de ellas", () => {
    const pauses = [
      { start: at(-50), end: at(-40) },
      { start: at(-30), end: at(-20) },
      { start: at(-10), end: at(-5) },
      { start: at(-1), end: at(1) }, // la cuarta es la que está en curso
      { start: at(30), end: at(40) },
    ];
    expect(storeStatus({ ...open, pauses }, NOW)).toMatchObject({ open: false, reason: "programada", reopensAt: at(1) });
  });

  it("si coinciden la pausa manual y una programada, se reabre cuando terminan las dos", () => {
    const s = { storeOpen: false, pausedUntil: at(1), pauses: [{ start: at(-1), end: at(4) }] };
    expect(storeStatus(s, NOW)).toEqual({ open: false, reason: "manual", reopensAt: at(4) });
    // pausa manual sin fecha + programada: no hay fecha de reapertura
    expect(storeStatus({ ...s, pausedUntil: null }, NOW).reopensAt).toBeNull();
  });

  it("ajustes viejos sin pausas siguen funcionando", () => {
    expect(storeStatus({ storeOpen: true } as never, NOW).open).toBe(true);
    expect(storeStatus({ storeOpen: false } as never, NOW).open).toBe(false);
  });

  it("nextPause devuelve la próxima que todavía no empezó", () => {
    const pauses = [
      { start: at(-3), end: at(-1) },
      { start: at(50), end: at(60) },
      { start: at(10), end: at(12) },
    ];
    expect(nextPause({ pauses }, NOW)).toEqual({ start: at(10), end: at(12) });
    expect(nextPause({ pauses: [] }, NOW)).toBeNull();
  });
});

describe("prepareOrder respeta las pausas", () => {
  const yerba = seedProducts.find((p) => p.slug === "yerba-tradicional-1kg")!;
  const input = {
    customerName: "Lucía",
    phone: "11 5555-1234",
    delivery: "retiro" as const,
    address: "",
    notes: "",
    paymentMethod: "efectivo" as const,
    cart: [{ productId: yerba.id, quantity: 1 }],
  };
  const settings = { ...seedSettings, closedMessage: "Volvemos el lunes." };

  it("abierta: arma el pedido", () => {
    expect(prepareOrder(input, seedProducts, settings, NOW)).toHaveProperty("draft");
  });

  it("dentro de una pausa programada: rechaza con el mensaje de la tienda", () => {
    const paused = { ...settings, pauses: [{ start: at(-1), end: at(1) }] };
    expect(prepareOrder(input, seedProducts, paused, NOW)).toEqual({ error: "Volvemos el lunes." });
    expect(prepareOrder(input, seedProducts, paused, NOW + 2 * 3_600_000)).toHaveProperty("draft"); // ya terminó
  });

  it("pausa manual con fecha: rechaza hasta esa fecha", () => {
    const paused = { ...settings, storeOpen: false, pausedUntil: at(2) };
    expect(prepareOrder(input, seedProducts, paused, NOW)).toHaveProperty("error");
    expect(prepareOrder(input, seedProducts, paused, NOW + 3 * 3_600_000)).toHaveProperty("draft");
  });
});

describe("fechas en hora de Argentina", () => {
  it("convierte lo que se escribe en el formulario a una fecha real (UTC-3)", () => {
    expect(argentinaToIso("2026-12-05T18:00")).toBe("2026-12-05T21:00:00.000Z");
    expect(argentinaToIso("2026-12-31T23:30")).toBe("2027-01-01T02:30:00.000Z"); // cruza de año
    expect(argentinaToIso("")).toBeNull();
    expect(argentinaToIso("5/12/2026 18:00")).toBeNull();
    expect(argentinaToIso("2026-13-45T99:99")).toBeNull();
  });

  it("ida y vuelta: lo que guardás es lo que ves, sin importar la zona horaria de la compu", () => {
    for (const local of ["2026-12-05T18:00", "2026-01-01T00:00", "2026-12-31T23:59"]) {
      expect(isoToArgentinaInput(argentinaToIso(local))).toBe(local);
    }
    expect(isoToArgentinaInput(null)).toBe("");
    expect(isoToArgentinaInput("basura")).toBe("");
  });

  it("muestra día y hora de Argentina", () => {
    expect(formatArgentina("2026-12-05T21:00:00.000Z")).toMatch(/05.12.*18:00/);
  });
});

describe("validatePauses", () => {
  const ok = { start: at(1), end: at(2) };

  it("acepta pausas bien armadas y una lista vacía", () => {
    expect(validatePauses([])).toBeNull();
    expect(validatePauses([ok])).toBeNull();
  });

  it(`acepta hasta ${MAX_PAUSES} y rechaza más`, () => {
    expect(validatePauses(Array(MAX_PAUSES).fill(ok))).toBeNull();
    expect(validatePauses(Array(MAX_PAUSES + 1).fill(ok))).toMatch(/hasta 5/);
  });

  it("rechaza fechas vacías o un fin que no es posterior al inicio", () => {
    expect(validatePauses([{ start: "", end: at(2) }])).toMatch(/pausa 1/);
    expect(validatePauses([ok, { start: at(3), end: "" }])).toMatch(/pausa 2/);
    expect(validatePauses([{ start: at(2), end: at(1) }])).toMatch(/después del inicio/);
    expect(validatePauses([{ start: at(2), end: at(2) }])).toMatch(/después del inicio/);
  });
});
