FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json ./server/package.json
COPY client/package.json ./client/package.json
RUN npm ci --omit=dev --workspace server --include-workspace-root
COPY server ./server
WORKDIR /app/server
EXPOSE 4000
CMD ["npm","start"]
