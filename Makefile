PREFIX ?= $(HOME)/.local
SHARE := $(PREFIX)/share/mdv

.PHONY: build test install uninstall

build:
	mkdir -p bin
	almide build src/main.almd -o bin/mdv

test: build
	almide check
	almide test
	spec/server.sh bin/mdv

# An install under another PREFIX reads its files with MDV_ASSETS=$(SHARE).
install: build
	mkdir -p $(PREFIX)/bin $(SHARE)/vendor/fonts
	install -m 755 bin/mdv $(PREFIX)/bin/mdv
	install -m 644 assets/*.css assets/*.js $(SHARE)/
	install -m 644 assets/vendor/*.* assets/vendor/LICENSE-* $(SHARE)/vendor/
	install -m 644 assets/vendor/fonts/* $(SHARE)/vendor/fonts/

uninstall:
	rm -f $(PREFIX)/bin/mdv
	rm -rf $(SHARE)
