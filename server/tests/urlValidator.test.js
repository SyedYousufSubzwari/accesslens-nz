const dns = require('dns').promises;
const { validateUrl, isPrivateAddress } = require('../src/services/urlValidator');

// After every test, put the real dns.lookup back.
afterEach(() => {
    jest.restoreAllMocks();
});

describe('validateUrl', () => {
    // Each of these must be refused. They are written as IP addresses
    // or plain mistakes, so none of them needs the internet.
    const bad = [
        ['empty text', ''],
        ['not an address', 'hello there'],
        ['ftp address', 'ftp://example.com'],
        ['file address', 'file:///etc/passwd'],
        ['localhost', 'http://localhost'],
        ['loopback IP', 'http://127.0.0.1'],
        ['private 10.x', 'http://10.0.0.5'],
        ['private 192.168.x', 'http://192.168.1.1'],
        ['cloud metadata address', 'http://169.254.169.254/latest/meta-data'],
        ['IPv6 loopback', 'http://[::1]/'],
        ['username in address', 'https://user:pass@example.com'],
        ['odd port', 'https://example.com:8080'],
        ['too long', 'https://example.com/' + 'a'.repeat(3000)],
    ];

    test.each(bad)('refuses %s', async (name, input) => {
        const result = await validateUrl(input);
        expect(result.ok).toBe(false);
    });

    // We replace the real DNS lookup with a fake one that returns a public address.
    test('accepts a website that points to a public address', async () => {
        jest.spyOn(dns, 'lookup').mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
        const result = await validateUrl('https://example.com');
        expect(result.ok).toBe(true);
    });

    // A normal-looking name that secretly points to a private address must be refused.
    test('refuses a website name that points to a private address', async () => {
        jest.spyOn(dns, 'lookup').mockResolvedValue([{ address: '127.0.0.1', family: 4 }]);
        const result = await validateUrl('https://sneaky.example.com');
        expect(result.ok).toBe(false);
    });

    // If the name does not exist, the scan is refused with a friendly reason.
    test('refuses a website name that cannot be found', async () => {
        jest.spyOn(dns, 'lookup').mockRejectedValue(new Error('not found'));
        const result = await validateUrl('https://does-not-exist.example');
        expect(result.ok).toBe(false);
    });

    // REAL network test: no fake lookup here, so it asks the real DNS.
    // It checks that a normal public site passes through the whole validator.
    // If your internet is off, this one fails and the others still pass.
    test('accepts a real public website (needs the internet)', async () => {
        const result = await validateUrl('https://www.nzherald.co.nz');
        expect(result.ok).toBe(true);
    });
});

describe('isPrivateAddress', () => {
    test('flags private ranges and allows public ones', () => {
        expect(isPrivateAddress('10.1.2.3')).toBe(true);
        expect(isPrivateAddress('172.16.0.1')).toBe(true);
        expect(isPrivateAddress('8.8.8.8')).toBe(false);
    });
});