export function boardPath(query: string) {
  return query === "tab=inquiry" ? "/board?tab=inquiry" : "/board";
}

// Never accept an arbitrary redirect URL, query string or fragment.
export function productReturn(value: unknown) {
  if (value === "/board" || value === "/board?tab=inquiry") return value;
  return typeof value === "string" && /^\/(?:products|purchase)\/[a-z0-9][a-z0-9-]{0,99}$/.test(value)
    ? value : "/";
}

export function accountLink(route: "/login" | "/signup", destination: unknown) {
  const path = productReturn(destination);
  return path === "/" ? route : route + "?returnTo=" + encodeURIComponent(path);
}
