package main

import (
	"context"
	"flag"
	"log"
	"os"
	"os/signal"
	"syscall"

	"sacmanager/internal/config"
	"sacmanager/internal/server"
	"sacmanager/web"
)

func main() {
	path := flag.String("config", "configs/server.yaml", "Server YAML config")
	flag.Parse()
	cfg, err := config.LoadServer(*path)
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
