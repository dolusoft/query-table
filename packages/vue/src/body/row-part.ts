/** A row that belongs to the data row above it: its details or its subtable. */
export const isRowPart = (tr: Element) =>
  tr.classList.contains('qt-details-row') ||
  tr.classList.contains('qt-subtable-row')
