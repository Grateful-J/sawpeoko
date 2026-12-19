# Home Assistant builds this on the device, from the folder npm run ha:app makes
# (docs/HOME-ASSISTANT.md): the built app in www/ and the shop server beside it.
# https://contributors.home-assistant.io/apps/guides/dockerfile/
FROM ghcr.io/home-assistant/base:3.24
RUN apk add --no-cache nodejs
COPY server.mjs parts.mjs /app/
COPY www /app/www
ENV SAWPEOKO_ROOT=/app/www
# Sent parts: /data is the app's own folder, kept through updates and in Home Assistant's backups.
ENV SAWPEOKO_DATA=/data
# Fail closed even if an older install still publishes 8080.
ENV SAWPEOKO_PORT=0
ENV SAWPEOKO_HA_OPTIONS=/data/options.json
CMD [ "node", "/app/server.mjs" ]
