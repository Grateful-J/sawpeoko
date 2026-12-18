# Home Assistant builds this on the device, from the folder npm run ha:app makes
# (docs/HOME-ASSISTANT.md): the built app in www/ and the shop server beside it.
# https://contributors.home-assistant.io/apps/guides/dockerfile/
FROM ghcr.io/home-assistant/base:3.24
RUN apk add --no-cache nodejs
COPY server.mjs /app/server.mjs
COPY www /app/www
ENV SAWPEOKO_ROOT=/app/www
CMD [ "node", "/app/server.mjs" ]
