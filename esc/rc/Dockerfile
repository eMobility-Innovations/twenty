# Remote Crew CRM: official Twenty plus our own company login (docs/esc/keycloak-login.md).
# The licence check and every Enterprise-licensed file stay as upstream ships them.
# Built by esc/rc/package.sh, which fills server/ and front/.
FROM twentycrm/twenty:v2.57.1
ARG IMAGE_REVISION
LABEL org.opencontainers.image.source="https://github.com/eMobility-Innovations/twenty" \
      org.opencontainers.image.revision="${IMAGE_REVISION}"
USER root
RUN rm -rf /app/packages/twenty-server/dist/front
COPY --chown=1000:1000 server/ /app/packages/twenty-server/dist/
COPY --chown=1000:1000 front/ /app/packages/twenty-server/dist/front/
USER 1000
