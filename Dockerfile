FROM node:22-alpine
WORKDIR /app
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev
COPY server/server.mjs ./server/
COPY src/roster.js ./src/
COPY public/models/map-data.json ./public/models/
EXPOSE 8080
CMD ["node", "server/server.mjs"]
