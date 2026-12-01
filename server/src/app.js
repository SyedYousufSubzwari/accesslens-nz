const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const scanRoutes = require('./routes/scans');

const app = express();

// Render puts one proxy in front of our app. This tells Express to trust it,
// so it sees the real visitor address (needed for rate limits).
app.set('trust proxy', 1);

app.use(helmet());        // safe HTTP headers
app.use(express.json());  // reads JSON request bodies
app.use(cookieParser());  // reads cookies, including our session cookie

app.get('/', (req, res) => {
    res.send('AccessLens NZ server is running');
});

app.use(healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/scans', scanRoutes);

module.exports = app;