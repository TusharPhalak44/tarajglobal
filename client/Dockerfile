FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm install --legacy-peer-deps

COPY . .
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

FROM nginx:alpine

# Stage built assets in /opt/dist and sync to /usr/share/nginx/html on startup
# so shared volumes always receive the latest hashed JS/CSS chunks and prerendered HTML.
COPY --from=builder /app/dist /opt/dist

EXPOSE 80
CMD ["sh", "-c", "find /usr/share/nginx/html -mindepth 1 -delete && cp -a /opt/dist/. /usr/share/nginx/html/ && exec nginx -g 'daemon off;'"]
