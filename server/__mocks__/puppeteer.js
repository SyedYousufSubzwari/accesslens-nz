// A fake Puppeteer for the tests.
// Jest finds a __mocks__ folder next to node_modules and uses the file in it
// automatically whenever any code does require('puppeteer').
// This does two things:
//   1. Jest can load it (the real package is an ES module and Jest cannot load that).
//   2. No test can ever start a real browser by accident.
module.exports = {
    launch: jest.fn(),
};
