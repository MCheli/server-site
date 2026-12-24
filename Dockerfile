# Build: render the page (diagrams inlined) and refuse anything that must not be public.
# Node matches .nvmrc; Dependabot moves the tag and digest together.
FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /app
COPY package.json ./
COPY scripts ./scripts
COPY src ./src
COPY diagrams ./diagrams
RUN node scripts/build.mjs && node scripts/check-sanitize.mjs dist

# Serve: official nginx (stable line) run unprivileged: uid 101, listens on 8080,
# pid and temp files in /tmp (nginx/nginx.conf), static files only.
# nginxinc/nginx-unprivileged stopped at 1.30.6, which has CRITICAL CVEs fixed in 1.30.7.
FROM nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce
RUN apk upgrade --no-cache
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
USER 101
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
