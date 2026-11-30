const DEV_SECRET = "growgar-local-dev-secret";

// A public fallback secret lets anyone forge an admin token. Require a real
// secret in every deployed environment; tests may use the shared test secret.
if (process.env.NODE_ENV !== "test") {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret === DEV_SECRET || secret.length < 32) {
    throw new Error(
      "Set a strong AUTH_SECRET (at least 32 characters) before starting the server."
    );
  }
}

// Shared with certificate IDs so both token and certificate signatures stay in sync.
export const AUTH_SECRET =
  process.env.NODE_ENV === "test"
    ? process.env.AUTH_SECRET || DEV_SECRET
    : process.env.AUTH_SECRET;
