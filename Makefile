PREFIX ?= $(HOME)/.local
SHARE := $(PREFIX)/share/mdv

.PHONY: build test install uninstall publish

build:
	mkdir -p bin
	tools/pack.sh
	almide build src/main.almd -o bin/mdv

test: build
	cd core && almide check && almide test
	almide check
	almide test
	spec/server.sh bin/mdv
	node --test spec/paths.test.mjs

# An install under another PREFIX finds its page with MDV_WEB=$(SHARE).
install: build
	mkdir -p $(PREFIX)/bin
	install -m 755 bin/mdv $(PREFIX)/bin/mdv
	rm -rf $(SHARE)
	mkdir -p $(SHARE)
	cp -R dist/. $(SHARE)/

uninstall:
	rm -f $(PREFIX)/bin/mdv
	rm -rf $(SHARE)

# The gh-pages branch is dist/ and nothing else.
publish: test
	tools/publish.sh
