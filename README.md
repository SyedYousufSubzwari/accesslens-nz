# AccessLens NZ

AccessLens NZ checks a web page for accessibility problems and lists them in order of what to fix first. It is built for small New Zealand businesses that use site builders like Wix, Squarespace and WordPress, and it explains each problem in simple language with steps for the builder.

This is the working code for the IT7745 IT Project (Whitecliffe, 2026).

Live site: https://accesslens-nz.onrender.com (the free server sleeps when idle, so the first visit can take a minute)

## What it does

- Scans one public web page with a real browser (Chromium) and axe-core.
- Scores each problem and sorts it into Fix first, Fix next or Fix later.
- Explains what is wrong, who it affects and how to fix it, with extra steps for Wix, Squarespace and WordPress where they are written.
- Lets you scan the page again after fixing and shows what was fixed, what remains and what is new.
- Downloads the report as a CSV file.
- Runs one scan at a time through a queue, and limits each account to 10 scans an hour.

## Built with

Node.js 22, Express, PostgreSQL (Neon), Puppeteer and axe-core, React with Vite, Jest and Supertest. It runs in Docker on Render.

## Run it on your own computer

You need Node.js 22 and a PostgreSQL database (a free Neon database works).

1. Copy `server/.env.example` to `server/.env` and fill in the values. Never commit this file.
   - `DATABASE_URL` is your database connection string.
   - `SESSION_SECRET` is not used by the code right now, so it can stay empty.
   - `NODE_ENV` stays `development` here. The Dockerfile sets `production` on Render, which switches on the Secure flag for the login cookie.
2. Set up the server:

   ```
   cd server
   npm install
   npm run migrate
   npm run seed
   npm run dev
   ```

3. In a second terminal, start the client:

   ```
   cd client
   npm install
   npm run dev
   ```

4. Open http://localhost:5173

The client sends every `/api` request to the server on port 3000, so both need to be running.

To run the finished build from one address, run `npm run build` in `client`, then start the server. It shows the built files at http://localhost:3000.

## Tests

```
cd server
npm test
npm run coverage
```

`npm run coverage` also prints how much of the code the tests run. One test (`urlValidator`) asks the real internet, so it fails if you are offline.

## Batch tool

`server/scripts/batch.js` scans a list of URLs and writes the results to CSV files. It adds the scans to the queue, and the server's worker runs them. Stop any local server first, or your computer will take scans from the deployed one. PowerShell drops a bare `--`, so the batch tool is called with `node` and not `npm run batch --`.

```
cd server
node scripts/batch.js batch-data/urls.csv --runs 10 --site https://your-service.onrender.com
```

`server/scripts/raw-axe.js` saves raw axe-core output for one page and compares it with what the report keeps.

## Folders

- `server/src`: routes, controllers, services and repositories. Only repositories talk to the database.
- `server/db`: database migrations and the guidance data.
- `server/tests`: automated tests.
- `server/scripts`: the batch and check tools.
- `client/src`: the React screens.
- `Dockerfile`: builds the client, then the server image with Chromium.

## Limits

- One page per scan, and only pages anyone on the internet can open.
- Automated tests cannot find every accessibility problem. Treat a report as a starting point.
- Some sites block automated browsers, and very heavy pages can time out on the free server.
- There is no scan history screen, print layout or account deletion yet.