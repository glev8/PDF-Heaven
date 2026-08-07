FROM node:20-alpine
WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY src ./src

# devices.yml is bind-mounted at runtime; provide a default so the image runs standalone too.
COPY devices.yml ./devices.yml

ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "src/index.js"]
