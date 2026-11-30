export function isValidCourtSuffix(value, useDocumentId) {
  const pattern = useDocumentId ? /^[0-9A-Za-z]{4}$/ : /^[0-9]{4}$/;
  return typeof value === "string" && pattern.test(value);
}
