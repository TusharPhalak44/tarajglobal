FROM node:20-alpine

WORKDIR /app

# Native build toolchain for bcrypt compilation on Alpine musl
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci --omit=dev --legacy-peer-deps || npm install --omit=dev

RUN apk del python3 make g++

COPY . .

RUN mkdir -p uploads/avatars uploads/resumes

ENV NODE_ENV=production
EXPOSE 5001

CMD ["node", "server.js"]
