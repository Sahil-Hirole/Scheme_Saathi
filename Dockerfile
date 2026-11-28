FROM node:22-slim

WORKDIR /app

# Install dependencies
COPY package.json ./
RUN npm install --no-audit --no-fund --legacy-peer-deps

# Copy application source
COPY . .

# Build static frontend assets into dist/
RUN npm run build

# Cloud Run defaults to PORT=8080
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
