FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build -- --configuration production

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/kino-frontend/browser /usr/share/nginx/html
# The production bundle calls the hosted API directly; point it at the nginx /api proxy
# instead so the Compose stack stays same-origin. The URL lives in a lazy chunk,
# so rewrite it in every emitted JS file rather than just main-*.js.
RUN find /usr/share/nginx/html -name '*.js' -exec sed -i 's#https://api-kino[.]riste[.]gjorgjiev[.]dev/api#/api#g' {} +
EXPOSE 80
