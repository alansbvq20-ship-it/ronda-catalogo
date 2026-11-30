const ars = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

/** 68000 -> "$ 68.000" */
export function formatARS(value: number) {
  return ars.format(value);
}
