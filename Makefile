SHELL := /bin/sh
.DEFAULT_GOAL := all

COMPOSE ?= docker compose
SERVICE ?=
ARGS ?=

DJANGO = $(COMPOSE) exec -T backend python manage.py

.PHONY: all help init up build down clean stop restart re logs ps health check test \
        demo demo-remove makemigrations migrate superuser manage shell dbshell fclean

all: up 

help: 
	@awk 'BEGIN {FS = ":.*## "; print "Usage : make [commande] [SERVICE=backend] [ARGS=...]\n"} /^[a-zA-Z_-]+:.*## / {printf "  %-18s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

	@set -eu; \
	if [ -e .env ]; then \
		printf '%s\n' '.env existant conservé.'; \
	else \
		umask 077; \
		postgres_password=$$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n'); \
		django_secret_key=$$(od -An -N48 -tx1 /dev/urandom | tr -d ' \n'); \
		if [ "$${#postgres_password}" -ne 64 ] || [ "$${#django_secret_key}" -ne 96 ]; then \
			printf '%s\n' 'Impossible de générer les secrets.' >&2; exit 1; \
		fi; \
		env_tmp=$$(mktemp .env.tmp.XXXXXX); \
		trap 'rm -f "$$env_tmp"' 0; \
		sed -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$$postgres_password/" \
		    -e "s/^DJANGO_SECRET_KEY=.*/DJANGO_SECRET_KEY=$$django_secret_key/" \
		    .env.example > "$$env_tmp"; \
		ln "$$env_tmp" .env; \
		printf '%s\n' '.env créé avec de nouveaux secrets.'; \
	fi

up: init 
	$(COMPOSE) up --build -d
	@printf '%s\n' 'Application : https://localhost:8443' 'État des services : make ps'

build: init 
	$(COMPOSE) build $(SERVICE)

down:
	$(COMPOSE) down

clean: down 

stop:
	$(COMPOSE) stop $(SERVICE)

restart: 
	$(COMPOSE) restart $(SERVICE)

re: up 

logs: 
	$(COMPOSE) logs --follow --tail=100 $(SERVICE)

ps:
	$(COMPOSE) ps

health:
	curl --fail --silent --show-error --insecure https://localhost:8443/api/health/
	@printf '\n'

check:
	$(COMPOSE) config --quiet
	$(DJANGO) check
	$(COMPOSE) exec -T frontend npm run lint

test: 

makemigrations:
	$(COMPOSE) run --rm --user "$$(id -u):$$(id -g)" -v ./backend:/app backend python manage.py makemigrations $(ARGS)

migrate: 
	$(DJANGO) migrate $(ARGS)

demo:
	$(DJANGO) seed_demo

demo-remove:
	$(DJANGO) seed_demo --remove

superuser: 
	$(DJANGO) createsuperuser

manage: 
	$(DJANGO) $(ARGS)

shell: 
	$(COMPOSE) exec $(or $(SERVICE),backend) sh

dbshell:
	$(COMPOSE) exec db sh -c 'exec psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

fclean: 
	$(COMPOSE) down --volumes
