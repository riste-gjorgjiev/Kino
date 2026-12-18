FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# The "docker" configuration targets a same-origin API: nginx proxies /api, so no
# hosted URL is baked in and the browser never makes a cross-origin request.
RUN npm run build -- --configuration docker

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/kino-frontend/browser /usr/share/nginx/html
EXPOSE 80
