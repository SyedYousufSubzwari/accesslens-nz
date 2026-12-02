// Builds the Express app but does not start it (index.js does that). Keeping the two apart means
// the tests can load the app with supertest without opening a real port.

const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const scanRoutes = require('./routes/scans');

const app = express();

// Render sits in front of the server as a proxy. This tells Express to trust it,
// so it sees the real visitor address (the login rate limit needs that) and knows the site is on https.
app.set('trust proxy', 1);

app.use(helmet()); // adds a set of safe security headers to every response, one line and done
app.use(express.json()); // lets me read the JSON a request sends
app.use(cookieParser()); // lets me read the login cookie

// The API routes. These have to come before the static files below.
app.use(healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/scans', scanRoutes);

// The finished React app is in client/dist (made by npm run build in the client folder, and by the Dockerfile on
// Render).
// From this file that is two levels up: server/src, then server, then the top folder, then client/dist.
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');

if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    // The build is there, so send it out. Visiting / gives index.html, and its script and style
    // files come from the same folder.
    app.use(express.static(clientDist));
} else {
    // No build yet (like when the tests run), so I keep the simple text reply.
    app.get('/', (req, res) => {
        res.send('AccessLens NZ server is running');
    });
}

module.exports = app;
