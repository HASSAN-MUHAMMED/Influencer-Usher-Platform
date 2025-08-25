# Builder
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
# Use npm install instead of ci since lockfile may not exist
RUN npm install --omit=dev
COPY src ./src
COPY .env ./.env
ENV NODE_ENV=production
RUN mkdir -p /dist && cp -r src /dist

# Runtime
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /dist ./
EXPOSE 4000
CMD ["node", "src/index.js"]
