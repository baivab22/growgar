// Small helper for auth-page URLs. Redirects are kept in the query string so
// a learner who hits a sign-in gate can continue where they left off after
// authenticating on the dedicated /login or /signup page.
export const authPath = (mode = "login", options = {}) => {
  const params = new URLSearchParams();
  if (options.role) params.set("role", options.role);
  if (options.redirect) params.set("redirect", options.redirect);
  const query = params.toString();
  return `/${mode}${query ? `?${query}` : ""}`;
};

// Only allow relative in-app redirects so auth URLs cannot be used to send
// users to an external site.
export const safeRedirect = (value) => {
  const path = typeof value === "string" ? value.trim() : "";
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  return path;
};
