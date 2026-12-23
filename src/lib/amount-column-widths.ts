/** Size each amount column independently using the document's formatted figures. */
export function amountColumnWidths(
  unitPrices: readonly string[],
  totals: readonly string[],
  measure: (text: string, bold: boolean) => number,
  padding: number,
) {
  const width = (amounts: readonly string[], words: readonly string[]) => Math.ceil(
    Math.max(0, ...amounts.map((amount) => measure(amount, true)), ...words.map((word) => measure(word, true))) + padding,
  );
  return {
    unitPrice: width(unitPrices, ["UNIT", "PRICE", "Subtotal:", "VAT", "GRAND", "TOTAL:"]),
    totalAmount: width(totals, ["TOTAL", "AMOUNT"]),
  };
}