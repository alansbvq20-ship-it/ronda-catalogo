const ars = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

/** Precio para mostrar: null = "a consultar". */
export function formatPrice(value: number | null, empty = "Consultar") {
  return value === null ? empty : ars.format(value);
}

/** 68000 -> "$ 68.000" */
export function formatARS(value: number) {
  return ars.format(value);
}
