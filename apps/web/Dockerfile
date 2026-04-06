FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.30.2 --activate
WORKDIR /app

# 安装依赖
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
RUN pnpm install --frozen-lockfile

# 构建
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
# shared 的依赖提升到根 node_modules，目录可能不存在，先创建空目录再按需复制
RUN mkdir -p ./packages/shared/node_modules
COPY --from=deps /app/packages/shared ./packages/shared
COPY . .

ARG API_URL=http://api:3001
ENV NEXT_PUBLIC_API_URL=${API_URL}

RUN pnpm --filter @geo/web build

# 生产镜像（Next.js standalone）
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public

EXPOSE 3000
CMD ["node", "apps/web/server.js"]
