require('dotenv').config(); // must run before anything reads process.env

const express = require('express');
const helmet = require('helmet');
const healthRoutes = require('./routes/health');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());       // safe HTTP headers
app.use(express.json()); // lets the server read JSON request bodies

app.get('/', (req, res) => {
    res.send('AccessLens NZ server is running');
});

app.use(healthRoutes);

app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
});