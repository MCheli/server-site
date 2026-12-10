# One-command setup and build. Node version: .nvmrc; pnpm version: package.json "packageManager"
# (corepack or pnpm 10 picks it up automatically).
.PHONY: setup build check test dev image

setup:
	pnpm install --frozen-lockfile

build:
	pnpm build

check:
	pnpm check

test:
	pnpm test

# Local preview of dist/ (plain static server; nginx headers and CSP are only in the image).
dev: build
	python3 -m http.server --directory dist 8000

# The production image, as CI builds it.
image:
	docker build -t server-site:dev .
