// A late status response must not clear a newer request in this tab.
export function releaseConfirmedRequest(slot: string, key: string, number: unknown) {
  if (typeof number !== "string" || !/^ORD-\d{13}-[0-9A-Z]{6}$/.test(number)) return false;
  try {
    if (sessionStorage.getItem(slot) === key) sessionStorage.removeItem(slot);
  } catch {
    // Storage may have been disabled during the request. The order still exists.
  }
  return true;
}
