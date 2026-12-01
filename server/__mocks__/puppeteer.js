// A fake Puppeteer for tests.
// Jest finds a __mocks__ folder next to node_modules and uses the file here
// automatically whenever any code does require('puppeteer').
// This does two things:
//   1. Jest can load it (the real package is an ES module that Jest can't load).
//   2. No test can ever launch a real browser by accident.
module.exports = {
    launch: jest.fn(),
};