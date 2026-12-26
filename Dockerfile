FROM node:24-bookworm-slim AS build
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-fund --no-audit
COPY game/ ./game/
COPY tools/build.mjs ./tools/
COPY server.mjs ./
RUN npm run build

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173
WORKDIR /app
COPY --from=build /build/dist/Host.mjs /build/dist/Pamali.html /build/dist/THREE-LICENSE.txt ./
# The command-line room check uses just ws. The server itself is bundled.
COPY --from=build /build/node_modules/ws ./node_modules/ws
COPY deploy/check.mjs ./deploy/
USER node
EXPOSE 4173
HEALTHCHECK --interval=30s --start-period=10s --timeout=5s --retries=3 \
  CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/healthz',{signal:AbortSignal.timeout(3000)}).then(async r=>{if(!r.ok||(await r.text()).trim()!=='pamali ok')process.exitCode=1}).catch(()=>process.exitCode=1)"]
CMD ["node", "Host.mjs"]
