# Estagio 1: Build da aplicacao
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npx prisma generate
RUN npm run build
RUN npx tsup prisma/seed.ts --out-dir dist

# Estagio 2: Imagem final de producao enxuta
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3333
ENV HOST=0.0.0.0
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
EXPOSE 3333
# Exemplo no backend/Dockerfile
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/seed.cjs && node dist/server.cjs"]