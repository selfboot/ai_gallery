export function columnLabel(columnNumber) {
  let current = columnNumber;
  let label = "";
  while (current > 0) {
    const digit = (current - 1) % 26;
    label = String.fromCharCode(65 + digit) + label;
    current = Math.floor((current - 1) / 26);
  }
  return label;
}
