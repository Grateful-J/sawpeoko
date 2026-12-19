FROM ghcr.io/home-assistant/base:3.24
RUN apk add --no-cache nodejs
WORKDIR /app
COPY . /app/
# The repository pins one release. A local build already includes www and the server.
RUN set -eu; \
    if [ -f release.sha256 ]; then \
      read -r hash archive < release.sha256; \
      version=${archive#sawpeoko-}; version=${version%.zip}; \
      wget -O "$archive" "https://github.com/Grateful-J/sawpeoko/releases/download/ha-$version/$archive"; \
      sha256sum -c release.sha256; \
      unzip -q "$archive"; \
      rm "$archive"; \
    fi; \
    test -s www/index.html && test -s server.mjs && test -s parts.mjs
ENV SAWPEOKO_ROOT=/app/www
ENV SAWPEOKO_DATA=/data
# Fail closed even if an older install still publishes 8080.
ENV SAWPEOKO_PORT=0
ENV SAWPEOKO_HA_OPTIONS=/data/options.json
# S6 clears the container environment unless the service explicitly loads it.
CMD [ "/command/with-contenv", "node", "/app/server.mjs" ]
