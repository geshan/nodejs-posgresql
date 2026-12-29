FROM node:26-alpine AS base
WORKDIR /src
COPY package*.json ./
EXPOSE 3000

FROM base AS production
ENV NODE_ENV=production
RUN npm ci
COPY --chown=node:node . ./
USER node
CMD ["npm", "start"]
