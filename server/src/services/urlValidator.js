const dns = require('dns').promises; // looks up the IP address behind a website name
const net = require('net'); // has helpers to check if a string is an IP address

const MAX_LENGTH = 2048; // reject silly long addresses

// Returns true if an IP address is one I must never scan (SSRF protection, NFR-07):
// the server itself, private networks, or the cloud's internal address (169.254.169.254 is the big one).
function isPrivateAddress(ip) {
    if (net.isIPv4(ip)) {
        const [a, b] = ip.split('.').map(Number);
        return (
            a === 0 || // "this network"
            a === 10 || // private range 10.x.x.x
            a === 127 || // loopback (this machine)
            (a === 169 && b === 254) || // link-local, includes cloud metadata 169.254.169.254
            (a === 172 && b >= 16 && b <= 31) || // private range 172.16-31.x.x
            (a === 192 && b === 168) || // private range 192.168.x.x
            (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT range
            a >= 224 // multicast and reserved
        );
    }

    if (net.isIPv6(ip)) {
        const lower = ip.toLowerCase();
        if (lower === '::1' || lower === '::') return true; // loopback and unspecified
        if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local (private)
        if (/^fe[89ab]/.test(lower)) return true; // link-local
        if (lower.startsWith('::ffff:')) return isPrivateAddress(lower.slice(7)); // IPv4 inside IPv6
        return false;
    }

    return true; // if it isn't a valid IP at all, treat it as unsafe
}

// Checks one address typed by a user. scanRunner also calls this for every request the page makes.
// Returns { ok: true, url: '...' } or { ok: false, reason: '...' }.
// The reason is simple wording I can show to the user.
async function validateUrl(input) {
    if (typeof input !== 'string' || input.trim() === '') {
        return { ok: false, reason: 'Please enter a web address.' };
    }
    if (input.length > MAX_LENGTH) {
        return { ok: false, reason: 'That web address is too long.' };
    }

    // Try to parse it. new URL() throws an error if it is not a valid address.
    let parsed;
    try {
        parsed = new URL(input.trim());
    } catch (err) {
        return { ok: false, reason: 'That does not look like a web address. Start it with https://' };
    }

    // Only normal web pages. This blocks file://, ftp://, javascript: and similar.
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { ok: false, reason: 'Only http and https addresses can be scanned.' };
    }

    // Addresses like https://user:pass@site.com are refused.
    if (parsed.username || parsed.password) {
        return { ok: false, reason: 'Addresses with a username or password are not allowed.' };
    }

    // Only the normal web ports. parsed.port is empty when the default port is used.
    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
        return { ok: false, reason: 'Only the standard web ports can be scanned.' };
    }

    // IPv6 addresses come wrapped in square brackets, so I remove them.
    const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();

    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal')) {
        return { ok: false, reason: 'That address is not a public website.' };
    }

    // If the host is already an IP address, check it directly.
    if (net.isIP(host)) {
        if (isPrivateAddress(host)) {
            return { ok: false, reason: 'That address is not a public website.' };
        }
        return { ok: true, url: parsed.toString() };
    }

    // Otherwise it is a name like example.com. Look up every IP it points to
    // and refuse if any of them is private. Remember: a name can point at several IPs and one private one is enough
    // to block it.
    let addresses;
    try {
        addresses = await dns.lookup(host, { all: true });
    } catch (err) {
        return { ok: false, reason: 'We could not find that website.' };
    }
    if (addresses.some((entry) => isPrivateAddress(entry.address))) {
        return { ok: false, reason: 'That address is not a public website.' };
    }

    return { ok: true, url: parsed.toString() };
}

module.exports = { validateUrl, isPrivateAddress };
