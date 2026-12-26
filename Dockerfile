# Stage 1: Build the React frontend
FROM node:22-slim AS frontend-builder
WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
ENV GENERATE_SOURCEMAP=false
ENV CI=false
RUN npm run build

# Stage 2: Production Node.js + Express + Socket.IO server serving API & frontend build
FROM node:22-slim AS runner
WORKDIR /app/backend

ENV NODE_ENV=production
ENV PORT=8000

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY backend/src ./src
COPY --from=frontend-builder /app/frontend/build /app/frontend/build

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8000) + '/api/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/app.js"]
