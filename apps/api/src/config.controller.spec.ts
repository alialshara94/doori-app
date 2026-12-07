import { ConfigController } from './config.controller.js';

describe('ConfigController', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('returns PUBLIC_WEB_URL without a trailing slash', () => {
    process.env.PUBLIC_WEB_URL = 'https://doori.example.com/';
    expect(new ConfigController().get()).toEqual({ publicWebUrl: 'https://doori.example.com', googleClientId: null });
  });

  it('falls back to the dev server address', () => {
    delete process.env.PUBLIC_WEB_URL;
    delete process.env.WEB_ORIGIN;
    expect(new ConfigController().get().publicWebUrl).toBe('http://localhost:5173');
  });
});
