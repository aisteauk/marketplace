FROM node:26-bookworm-slim AS ui
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig*.json ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM golang:1.27-bookworm AS api
WORKDIR /app/server
COPY server/go.mod server/go.sum ./
RUN go mod download && go mod verify
COPY server/cmd ./cmd
RUN CGO_ENABLED=0 go build -trimpath -o /app/voltkey ./cmd/api

FROM debian:bookworm-slim
WORKDIR /app/server
COPY --from=api /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=api /app/voltkey ./voltkey
COPY --from=ui /app/dist /app/dist
COPY db /app/db
USER 65532:65532
EXPOSE 8080
CMD ["sh", "-c", "./voltkey -setup-demo && exec ./voltkey -web ../dist"]
