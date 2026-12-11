# syntax=docker/dockerfile:1

ARG NODE_VERSION=24

# ---- deps: installed node_modules from the lockfile --------------------------
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# ---- dev: Vite dev server with HMR (used by compose.dev.yaml) ----------------
FROM deps AS dev
EXPOSE 80
# The source is bind-mounted; reinstall only if the lockfile changed.
CMD ["sh", "-c", "npm install --no-audit --no-fund && exec npx vite --host 0.0.0.0 --port 80 --strictPort"]

# ---- build: typecheck + production bundle ------------------------------------
FROM deps AS build
COPY . .
RUN npm run build

# ---- runtime: static files behind nginx (default target) ---------------------
FROM nginx:1.29-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
