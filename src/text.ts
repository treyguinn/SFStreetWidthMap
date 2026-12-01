export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** "SANCHEZ ST" -> "Sanchez St", "01ST AVE" -> "1st Ave". */
export const titleCase = (s: string) =>
  s.toLowerCase().replace(/\b0+(?=\d)/g, "").replace(/(^|[\s\-/])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
