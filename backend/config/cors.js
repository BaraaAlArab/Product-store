// CORS policy.
//
// The API authenticates with bearer tokens (no cookies), so CORS is not the
// main security boundary — but restricting it still costs nothing and keeps
// random websites from getting readable responses.
//
// Deployment safety: if CLIENT_URL is not configured there is no allowlist to
// enforce, so we fall back to the previous open behaviour (with a warning).
// A wrong/typo'd value would silently break login and checkout on the live
// site, which is far worse than a slightly permissive policy.

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

export const normalizeOrigin = (value) =>
  typeof value === "string" ? value.trim().replace(/\/+$/, "").toLowerCase() : "";

// CLIENT_URL may contain several comma-separated origins.
export const parseClientUrls = (value) =>
  String(value || "")
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);

export const isOriginAllowed = (
  origin,
  {clientUrls = [], allowAll = false} = {}
) => {
  // No Origin header: curl, server-to-server, same-origin navigation.
  if (!origin) return true;
  const clean = normalizeOrigin(origin);
  if (LOCAL_ORIGIN.test(clean)) return true;
  if (clientUrls.includes(clean)) return true;
  return allowAll;
};

export const buildCorsOptions = ({clientUrl = process.env.CLIENT_URL} = {}) => {
  const clientUrls = parseClientUrls(clientUrl);
  const allowAll = clientUrls.length === 0;

  if (allowAll) {
    console.warn(
      "[cors] CLIENT_URL is not set — allowing all origins. " +
        "Set CLIENT_URL in production to restrict browser access."
    );
  }

  return {
    origin(origin, callback) {
      // Returning false omits the CORS headers; the browser blocks the
      // response. We do not throw, so non-browser clients are unaffected.
      callback(null, isOriginAllowed(origin, {clientUrls, allowAll}));
    },
  };
};
