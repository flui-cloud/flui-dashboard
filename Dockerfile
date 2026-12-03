# Build on native arch ($BUILDPLATFORM): ng build output is arch-neutral, so
# skip arm64 emulation — only the nginx stage below is per-arch.
FROM --platform=$BUILDPLATFORM node:22.23-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS builder
WORKDIR /app
# Pin pnpm to a 9.x release. pnpm 10 introduced ERR_PNPM_IGNORED_BUILDS as a
# hard error during `pnpm install --frozen-lockfile` even for transitive deps
# we explicitly never need to build, and the pnpm-lock.yaml in this repo is
# at lockfileVersion 9.0 which both 9.x and 10.x understand.
RUN npm install -g pnpm@9
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN npm run build

FROM nginx:1.31-alpine@sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae
RUN apk upgrade --no-cache
COPY --from=builder /app/dist/flui.dashboard/browser /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
