package main

import (
	"context"
	"flag"
	"log"
	"os"
	"os/signal"
	"syscall"

	"github.com/gin-gonic/gin"

	"sacmanager/internal/server"
	"sacmanager/web"
)

func main() {
	path := flag.String("config", "configs/server.yaml", "Server YAML config")
	flag.Parse()
	if os.Getenv(gin.EnvGinMode) == "" {
		gin.SetMode(gin.ReleaseMode)
	}
	cfg, password, err := server.Initialize(*path, os.Getenv("SAC_DOCKER") == "1")
	if password != "" {
		log.Printf("Initial admin password (change on first login): %s", password)
	}
	if err != nil {
		log.Fatal(err)
	}
	assets, err := web.Assets()
	if err != nil {
		log.Fatal(err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err = server.Run(ctx, cfg, assets); err != nil {
		log.Fatal(err)
	}
}
