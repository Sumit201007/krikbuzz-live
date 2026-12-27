FROM node:22-alpine AS builder
WORKDIR /app

RUN apk add --no-cache openssl libc6-compat

COPY package.json ./
COPY backend/package.json ./backend/
COPY prisma ./prisma/

RUN npm install --workspace=backend --include-workspace-root --no-audit --no-fund
COPY backend ./backend

RUN npx prisma generate --schema=prisma/schema.prisma
RUN npm run build --workspace=backend

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN apk add --no-cache openssl libc6-compat

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/backend/package.json ./backend/package.json
COPY --from=builder /app/backend/dist ./backend/dist

EXPOSE 4000
CMD ["sh", "-c", "if [ \"${RUN_DB_INIT:-true}\" = \"true\" ]; then npx prisma db push --schema=prisma/schema.prisma --skip-generate && npx tsx prisma/seed.ts; else sleep 4; fi && node backend/dist/server.js"]
