# Étape 1 : Build
FROM node:20-slim AS build-env
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Étape 2 : Production (dépendances runtime uniquement)
FROM node:20-slim AS production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY --from=build-env /app/build ./build

EXPOSE 3000
CMD ["npm", "run", "start"]