const config = require('../../src/config');

describe('Configuration', () => {
  test('should have required configuration properties', () => {
    expect(config).toHaveProperty('server');
    expect(config).toHaveProperty('openai');
    expect(config).toHaveProperty('upload');
    expect(config).toHaveProperty('blob');
    expect(config).toHaveProperty('rateLimit');
    expect(config).toHaveProperty('currency');
  });

  test('should have valid server configuration', () => {
    expect(config.server).toHaveProperty('port');
    expect(config.server).toHaveProperty('env');
    expect(config.server).toHaveProperty('timeout');
    expect(typeof config.server.port).toBe('number');
    expect(typeof config.server.timeout).toBe('number');
  });

  test('should have valid upload configuration', () => {
    expect(config.upload).toHaveProperty('maxFileSize');
    expect(config.upload).toHaveProperty('maxFiles');
    expect(config.upload).toHaveProperty('allowedTypes');
    expect(config.upload).toHaveProperty('allowedExtensions');
    expect(Array.isArray(config.upload.allowedTypes)).toBe(true);
    expect(Array.isArray(config.upload.allowedExtensions)).toBe(true);
  });

  test('should have valid rate limit configuration', () => {
    expect(config.rateLimit).toHaveProperty('windowMs');
    expect(config.rateLimit).toHaveProperty('max');
    expect(config.rateLimit).toHaveProperty('message');
    expect(typeof config.rateLimit.windowMs).toBe('number');
    expect(typeof config.rateLimit.max).toBe('number');
  });
});
