export function afterLoginPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") ||
      /[\\\s]/.test(value) || value.length > 512) return "/panel";

  const parsed = new URL(value, "https://aaahoraque.invalid");
  const savedCareerComparison = /^\/degrees\/saved-comparisons\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(parsed.pathname);
  if (!savedCareerComparison && !["/panel", "/panel/careers", "/subjects", "/subjects/decision", "/degrees", "/degrees/personalized-test", "/degrees/personalized-results", "/degrees/saved-orientation", "/erasmus", "/orientacion-rapida"].includes(parsed.pathname)) {
    return "/panel";
  }
  const panelAnchor = parsed.pathname === "/panel" && ["#perfil", "#favoritos", "#expediente", "#careers"].includes(parsed.hash);
  return parsed.pathname + parsed.search + (panelAnchor ? parsed.hash : "");
}

export function accountPath(path: "/login" | "/registro", next: string) {
  return `${path}?${new URLSearchParams({ next: afterLoginPath(next) })}`;
}
