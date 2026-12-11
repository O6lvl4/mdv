PREFIX ?= $(HOME)/.local
SHARE := $(PREFIX)/share/mdv

.PHONY: build test install uninstall

build:
	mkdir -p bin
	almide build src/main.almd -o bin/mdv

test: build
	almide check
	almide test
	spec/links.sh bin/mdv

# An install under another PREFIX reads its files with MDV_ASSETS=$(SHARE).
install: build
	mkdir -p $(PREFIX)/bin $(SHARE)/vendor
	install -m 755 bin/mdv $(PREFIX)/bin/mdv
	install -m 644 assets/style.css assets/app.js $(SHARE)/
	install -m 644 assets/vendor/* $(SHARE)/vendor/

uninstall:
	rm -f $(PREFIX)/bin/mdv
	rm -rf $(SHARE)
