.PHONY: all web test release

BIN_DIR := service/bin
BINARY := $(BIN_DIR)/SacManager
CMD := ./service/cmd/SacManager
ifeq ($(OS),Windows_NT)
BINARY := $(BIN_DIR)/SacManager.exe
endif

all: web
	mkdir -p $(BIN_DIR)
	CGO_ENABLED=0 go build -trimpath -o $(BINARY) $(CMD)

web:
	npm --prefix web ci
	npm --prefix web run build

test: web
	go test ./...

release: web
	mkdir -p $(BIN_DIR)/linux-amd64 $(BIN_DIR)/linux-arm64
	CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -o $(BIN_DIR)/SacManager.exe $(CMD)
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -o $(BIN_DIR)/linux-amd64/SacManager $(CMD)
	CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -o $(BIN_DIR)/linux-arm64/SacManager $(CMD)
