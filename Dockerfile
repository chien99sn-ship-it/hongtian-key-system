FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache font-noto-cjk
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.js ./
COPY public ./public
ENV PORT=8080 DATA_FILE=/data/data.json
EXPOSE 8080
CMD ["node","server.js"]
