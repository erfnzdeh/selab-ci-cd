# Nginx: the only entry point. Serves the frontend and proxies /api/ to the
# backend. Build context is the repository root (it needs frontend/).
FROM nginx:1.29-alpine

# Our own main config replaces the image's; drop the default server block.
COPY nginx/nginx.conf /etc/nginx/nginx.conf
RUN rm -f /etc/nginx/conf.d/default.conf

# The frontend is part of the image, not a mounted folder.
COPY --chown=nginx:nginx frontend/ /usr/share/nginx/html/

# Run as the image's own unprivileged user (uid 101). That is why the config
# listens on 8080 (no root needed) and keeps its pid and temp files in /tmp.
USER nginx
EXPOSE 8080

# A plain local check that the server answers.
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
