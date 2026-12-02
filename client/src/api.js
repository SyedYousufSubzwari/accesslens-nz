// All calls to the server go through this one function, so the error handling is in one place.
async function request(method, path, body) {
    // same-origin sends the login cookie (the browser does it, I never touch the token)
    const options = { method, headers: {}, credentials: 'same-origin' };

    // Only send a body (the data) when there is one.
    if (body !== undefined) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    const response = await fetch('/api' + path, options);

    // Some replies have no body, so reading the JSON can fail. That is fine, it just stays null.
    let data = null;
    try {
        data = await response.json();
    } catch {
        data = null;
    }

    // The server sends errors as { error: { code, message } }. I turn that into a normal JavaScript
    // error, so each screen can use try/catch and show err.message to the user.
    if (!response.ok) {
        const err = new Error(data?.error?.message || 'Something went wrong. Please try again.');
        err.code = data?.error?.code || 'UNKNOWN';
        err.status = response.status;
        throw err;
    }

    return data;
}

// One small function for each thing the app can ask the server to do. Screens never write a URL themselves.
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
