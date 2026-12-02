# ---------- Stage 1: build the React app ----------
# This stage only exists to make the client/dist files. Nothing from it except
# those files goes into the final image, so the image stays small (no Vite, no client node_modules).
FROM node:22-slim AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---------- Stage 2: the server image ----------
FROM node:22-slim

# Chromium is the browser that runs the scans. fonts-liberation gives it normal fonts.
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

# Puppeteer should use the Chromium I just installed, not download its own.
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# Remember: NODE_ENV=production is what turns on the Secure flag on the login cookie (see cookieOptions in
# authController). Render runs the site over https, so it works there. Locally (npm run dev) it is not set,
# so the cookie works on http too.
ENV NODE_ENV=production

WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/ ./

# Copy the built React files from stage 1. They land in /app/client/dist,
# which is where app.js looks for them.
COPY --from=client-build /app/client/dist /app/client/dist

CMD ["npm", "start"]