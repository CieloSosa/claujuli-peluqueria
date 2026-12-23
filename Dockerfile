# Clau Juli: PocketBase + página pública + reservas + panel
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum main.go ./
RUN go mod download && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /pocketbase .

FROM alpine:3.22
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /pb
COPY --from=build /pocketbase /pb/pocketbase
COPY pb_hooks /pb/pb_hooks
COPY pb_migrations /pb/pb_migrations
COPY pb_public /pb/pb_public
# Los datos (turnos, fotos, precios) viven acá: montar como volumen en Dokploy
VOLUME /pb/pb_data
EXPOSE 8080
CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8080"]
