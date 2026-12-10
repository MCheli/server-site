# Build: render the page (diagrams inlined) and refuse anything that must not be public.
# Node matches .nvmrc; Dependabot moves the tag and digest together.
FROM node:24.23.0-alpine@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS build
WORKDIR /app
COPY package.json ./
COPY scripts ./scripts
COPY src ./src
COPY diagrams ./diagrams
RUN node scripts/build.mjs && node scripts/check-sanitize.mjs dist

# Serve: unprivileged nginx (uid 101, listens on 8080), static files only.
FROM nginxinc/nginx-unprivileged:stable-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
USER root
RUN apk upgrade --no-cache
USER 101
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
