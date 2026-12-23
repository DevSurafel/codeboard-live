# Stage 1: install dependencies and build the React client
FROM node:20-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
# Optional: only set when the UI talks to a backend on another origin
ARG REACT_APP_BACKEND_URL=
ENV REACT_APP_BACKEND_URL=$REACT_APP_BACKEND_URL
RUN npm run build && npm prune --omit=dev

# Stage 2: one Node process serves the build, Socket.IO and /api/run
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/build ./build
COPY package.json server.js ./
COPY server ./server
COPY src/Action.js src/languages.js ./src/
USER node
EXPOSE 8000
ENV PORT=8000
CMD ["node", "server.js"]
