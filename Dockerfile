# Build: render the page (diagrams inlined) and refuse anything that must not be public.
# Node matches .nvmrc; Dependabot moves the tag and digest together.
FROM node:24.24.0-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build
WORKDIR /app
COPY package.json ./
COPY scripts ./scripts
COPY src ./src
COPY diagrams ./diagrams
RUN node scripts/build.mjs && node scripts/check-sanitize.mjs dist

# Serve: official nginx (stable line) run unprivileged: uid 101, listens on 8080,
# pid and temp files in /tmp (nginx/nginx.conf), static files only.
# nginxinc/nginx-unprivileged stopped at 1.30.6, which has CRITICAL CVEs fixed in 1.30.7.
FROM nginx:1.30.9-alpine@sha256:f4d899d80aace5e118306956588eb256be0a1bcac97058d98e4788cd1c9082d5
RUN apk upgrade --no-cache
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
USER 101
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
