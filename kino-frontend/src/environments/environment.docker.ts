export const environment = {
  production: true,
  // Docker Compose build: nginx proxies /api to the backend container, so the SPA
  // stays same-origin (no hosted API URL, no CORS). Selected by the Dockerfile via
  // the "docker" configuration's fileReplacement against environment.prod.ts.
  apiUrl: '/api'
};
