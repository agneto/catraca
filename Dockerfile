# syntax=docker/dockerfile:1

# Dependências completas (build e testes)
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Compilação do TypeScript
FROM deps AS build
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# Imagem dos gates: código completo, roda typecheck, build e testes
FROM deps AS gates
COPY . .
CMD ["sh", "-c", "npm run check:arch && npm run typecheck && npm run build && npm test"]

# Imagem do produto
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY migrations ./migrations
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
