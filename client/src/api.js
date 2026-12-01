// All calls to the server go through this one function, so error handling lives in one place.
async function request(method, path, body) {
    const options = { method, headers: {}, credentials: 'same-origin' }; // same-origin sends the login cookie

    // Only send a body (the data) when we have one.
    if (body !== undefined) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    const response = await fetch('/api' + path, options);

    // Some replies have no body, so reading the JSON can fail. That is fine.
    let data = null;
    try {
        data = await response.json();
    } catch {
        data = null;
    }

    // The server sends errors as { error: { code, message } }. We turn that into a normal JavaScript
    // error, so screens can use try/catch and show err.message to the user.
    if (!response.ok) {
        const err = new Error(data?.error?.message || 'Something went wrong. Please try again.');
        err.code = data?.error?.code || 'UNKNOWN';
        err.status = response.status;
        throw err;
    }

    return data;
}

// One small function for each thing the app can ask the server to do.
export const api = {
    register: (email, password) => request('POST', '/auth/register', { email, password }),
    login: (email, password) => request('POST', '/auth/login', { email, password }),
    logout: () => request('POST', '/auth/logout'),
    me: () => request('GET', '/auth/me'),
    submitScan: (url) => request('POST', '/scans', { url }),
    getScan: (id) => request('GET', `/scans/${id}`),
    getReport: (id) => request('GET', `/scans/${id}/report`),
    rescan: (id) => request('POST', `/scans/${id}/rescan`),
    getComparison: (id) => request('GET', `/scans/${id}/comparison`),
};