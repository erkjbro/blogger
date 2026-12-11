# syntax=docker/dockerfile:1

# Phase 1 placeholder: serves a static status page and proxies /api.
# Phase 3 adds a Node build stage for the Vite app and copies its dist/ here.
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY placeholder/ /usr/share/nginx/html/
EXPOSE 80
