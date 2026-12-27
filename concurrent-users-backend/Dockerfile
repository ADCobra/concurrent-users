FROM node:22-alpine AS backend
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js worker.js ./
COPY src ./src
USER node
EXPOSE 4000
CMD ["node", "server.js"]

# The same, with what it takes to start other containers.
FROM backend AS worker
USER root
COPY --from=docker:29-cli /usr/local/bin/docker /usr/local/bin/docker
CMD ["node", "worker.js"]
