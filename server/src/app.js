const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const scanRoutes = require('./routes/scans');

const app = express();

// Render sits in front of our server as a proxy. This tells Express to trust it,
// so it sees the real visitor address (needed for the rate limits) and knows the site uses https.
app.set('trust proxy', 1);

app.use(helmet()); // adds a set of safe security headers to every response
app.use(express.json()); // lets us read JSON sent in a request
app.use(cookieParser()); // lets us read the login cookie

// The API routes. These must come before the static files below.
app.use(healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/scans', scanRoutes);

// The finished React app lives in client/dist (made by "npm run build" in the client folder).
// From this file, that folder is two levels up: server/src -> server -> top folder -> client/dist.
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');

if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    // The build exists, so serve it. Visiting / shows index.html, and its script and style
    // files come from the same folder.
    app.use(express.static(clientDist));
    } else {
    // No build yet (for example while running the tests), so keep the simple text reply.
    app.get('/', (req, res) => {
        res.send('AccessLens NZ server is running');
    });
}

module.exports = app;