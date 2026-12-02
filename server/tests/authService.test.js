// Tests for authService. The repositories are mocked, so no database is needed.
// argon2 is real, because I want to check the password really gets hashed.

jest.mock('../src/repositories/userRepository');
jest.mock('../src/repositories/sessionRepository');

const argon2 = require('argon2');
const userRepository = require('../src/repositories/userRepository');
const sessionRepository = require('../src/repositories/sessionRepository');
const authService = require('../src/services/authService');

// Reset the fake calls before every test so one test cannot affect the next.
beforeEach(() => {
    jest.clearAllMocks();
    userRepository.createUser.mockResolvedValue({ id: 'u1', email: 'owner@example.nz' });
});

describe('register', () => {
    test('stores an Argon2id hash and never the password', async () => {
        await authService.register('Owner@Example.nz', 'a-long-password');

        const [email, storedHash] = userRepository.createUser.mock.calls[0];
        expect(email).toBe('owner@example.nz'); // saved in lower case
        expect(storedHash).toMatch(/^\$argon2id\$/);
        expect(storedHash).not.toContain('a-long-password');
    });

    test('stores only the hash of the session token', async () => {
        const { token } = await authService.register('owner@example.nz', 'a-long-password');

        const storedId = sessionRepository.createSession.mock.calls[0][0];
        expect(storedId).toHaveLength(64);
        expect(storedId).not.toBe(token);
    });

    test.each([
        ['a missing email', undefined, 'a-long-password'],
        ['an invalid email', 'not-an-email', 'a-long-password'],
        ['a short password', 'owner@example.nz', 'short'],
        ['a huge password', 'owner@example.nz', 'x'.repeat(500)],
    ])('refuses %s', async (name, email, password) => {
        await expect(authService.register(email, password)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    });

    test('refuses an email that is already registered', async () => {
        userRepository.createUser.mockRejectedValue({ code: '23505' }); // Postgres "already exists"
        await expect(authService.register('owner@example.nz', 'a-long-password')).rejects.toMatchObject({
            code: 'EMAIL_TAKEN',
        });
    });
});

describe('login', () => {
    test('accepts the right password and starts a session', async () => {
        const hash = await argon2.hash('correct-password', { type: argon2.argon2id });
        userRepository.findByEmail.mockResolvedValue({ id: 'u1', email: 'owner@example.nz', password_hash: hash });

        const result = await authService.login('owner@example.nz', 'correct-password');
        expect(result.token).toHaveLength(64);
        expect(result.user.email).toBe('owner@example.nz');
    });

    test('gives the same error for a wrong password and an unknown email', async () => {
        const hash = await argon2.hash('correct-password', { type: argon2.argon2id });
        userRepository.findByEmail.mockResolvedValueOnce({ id: 'u1', email: 'owner@example.nz', password_hash: hash });
        await expect(authService.login('owner@example.nz', 'wrong-password')).rejects.toMatchObject({
            code: 'INVALID_CREDENTIALS',
        });

        userRepository.findByEmail.mockResolvedValueOnce(undefined);
        await expect(authService.login('nobody@example.nz', 'whatever-password')).rejects.toMatchObject({
            code: 'INVALID_CREDENTIALS',
        });
    });
});

describe('getUserFromToken', () => {
    test('returns null when there is no token', async () => {
        expect(await authService.getUserFromToken(undefined)).toBeNull();
    });

    test('returns null when the session is missing or expired', async () => {
        sessionRepository.findValidSession.mockResolvedValue(undefined);
        expect(await authService.getUserFromToken('some-token')).toBeNull();
    });

    test('returns the user for a valid session', async () => {
        sessionRepository.findValidSession.mockResolvedValue({ user_id: 'u1', email: 'owner@example.nz' });
        expect(await authService.getUserFromToken('some-token')).toEqual({ id: 'u1', email: 'owner@example.nz' });
    });
});
