FROM node:24-bookworm-slim AS frontend
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/index.html web/vite.config.js ./
COPY web/src ./src
RUN npm run build

FROM golang:1.27.5-bookworm AS go-base
WORKDIR /app
ENV CGO_ENABLED=0
COPY go.mod go.sum ./
RUN go mod download
COPY internal ./internal
COPY service/cmd ./service/cmd

FROM go-base AS server-build
COPY web/assets.go ./web/assets.go
COPY --from=frontend /app/web/dist ./web/dist
RUN go build -trimpath -o /bin/SacManager ./service/cmd/SacManager

FROM debian:bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
USER 1000:1000

FROM runtime AS server
COPY --from=server-build /bin/SacManager /usr/local/bin/SacManager
ENTRYPOINT ["SacManager"]
ENV SAC_DOCKER=1
USER root
RUN install -d -o 1000 -g 1000 /config /data /storage
USER 1000:1000
CMD ["-config", "/config/server.docker.yaml"]
