FROM golang:1.27-alpine AS build

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/ots-api ./cmd/api

FROM alpine:3.23

# Ders saatleri ve yoklama pencereleri okul saatine göre hesaplanır.
ENV TZ=Europe/Istanbul
RUN apk upgrade --no-cache && apk add --no-cache tzdata && addgroup -S app && adduser -S app -G app
WORKDIR /app
COPY --from=build /out/ots-api /app/ots-api
# Yükleme klasörü uygulama kullanıcısına ait olmalı; bağlanan volume bu sahipliği devralır.
RUN mkdir -p /app/uploads && chown -R app:app /app/uploads

USER app
EXPOSE 8080

ENTRYPOINT ["/app/ots-api"]

