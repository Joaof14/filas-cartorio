# Estagio 1: Compilacao do Frontend SPA
FROM node:20-alpine AS builder


WORKDIR /app


COPY package*.json ./
RUN npm ci


COPY . .


RUN npm run build


# Estagio 2: Servidor estatico Nginx de altissima velocidade
FROM nginx:1.25-alpine


COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf


EXPOSE 80


CMD ["nginx", "-g", "daemon off;"]
