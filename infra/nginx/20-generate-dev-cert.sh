#!/bin/sh
set -eu
mkdir -p /etc/nginx/certs
if [ ! -f /etc/nginx/certs/dev.crt ] || [ ! -f /etc/nginx/certs/dev.key ] \
  || ! openssl x509 -checkend 0 -noout -in /etc/nginx/certs/dev.crt >/dev/null 2>&1; then
  openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
    -keyout /etc/nginx/certs/dev.key -out /etc/nginx/certs/dev.crt \
    -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1'
fi
