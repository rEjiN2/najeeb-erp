/** Keyboard entry for invoice lines: Enter walks Qty > Rate > product picker.
 * Cells carry data-cell="<field>-<lineKey>"; the picker's wrapper carries
 * data-product-picker. The short delay lets a closing popover give back focus
 * first and a new row mount. */
export function focusCell(cell: string) {
  setTimeout(() => {
    document
      .querySelector<HTMLElement>(`[data-cell="${cell}"]`)
      ?.focus({ preventScroll: false });
  }, 80);
}

export function focusPicker() {
  setTimeout(() => {
    document
      .querySelector<HTMLElement>("[data-product-picker] button")
      ?.focus();
  }, 0);
}

/** Enter in a cell: run `next` instead of submitting or doing nothing. */
export function onEnter(next: () => void) {
  return (event: { key: string; preventDefault: () => void }) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    next();
  };
}
