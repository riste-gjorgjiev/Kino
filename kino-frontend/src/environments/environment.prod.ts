export const environment = {
  production: true,
  // Absolute URL of the hosted backend. Cloudflare Pages serves only static files,
  // so the SPA calls the API directly and the backend's CORS must allow the Pages origin.
  // The local Docker Compose stack overrides the base href with its nginx /api proxy.
  apiUrl: 'https://api-kino.riste-gjorgjiev.dev/api'
};
