# Start from a small Linux image that has Node 22 installed.
FROM node:22-slim

# Install Chromium (the browser Puppeteer will drive) and a basic font,
# so pages render text properly. Then delete the install cache to keep the image small.
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium fonts-liberation \
    && rm -rf /var/lib/apt/lists/*

# Tell Puppeteer not to download its own Chromium, and to use the one we just installed.
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# All app files live in /app/server inside the image.
WORKDIR /app/server

# Copy only the package files first and install. Docker caches this step,
# so later code changes don't reinstall every package.
COPY server/package*.json ./
RUN npm ci --omit=dev

# Now copy the rest of the server code.
COPY server/ ./

# The app listens on the PORT that Render gives it.
EXPOSE 3000
CMD ["npm", "start"]