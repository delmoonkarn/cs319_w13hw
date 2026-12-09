import { describe, expect, it } from 'vitest';
import { findService, normalizeStreamUrl, serviceName, serviceOf } from './streamLinks';

describe('normalizeStreamUrl', () => {
  it('keeps full http(s) URLs', () => {
    expect(normalizeStreamUrl(' https://www.netflix.com/title/81564899 ')).toBe('https://www.netflix.com/title/81564899');
    expect(normalizeStreamUrl('http://example.org/watch?v=1')).toBe('http://example.org/watch?v=1');
  });

  it('adds https:// when the scheme is missing', () => {
    expect(normalizeStreamUrl('crunchyroll.com/series/GRDV0019R')).toBe('https://crunchyroll.com/series/GRDV0019R');
  });

  it('rejects unsafe schemes, blanks and things that are not URLs', () => {
    expect(normalizeStreamUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeStreamUrl('data:text/html,hi')).toBeNull();
    expect(normalizeStreamUrl('   ')).toBeNull();
    expect(normalizeStreamUrl('not a url')).toBeNull();
    expect(normalizeStreamUrl('netflix')).toBeNull();
  });
});

describe('serviceName', () => {
  it('names known services and falls back to the hostname', () => {
    expect(serviceName('https://www.netflix.com/title/1')).toBe('Netflix');
    expect(serviceName('https://m.youtube.com/watch?v=x')).toBe('YouTube');
    expect(serviceName('https://www.example.org/a')).toBe('example.org');
  });
});

describe('findService', () => {
  it('matches by hostname first, then by the link name', () => {
    expect(findService('https://www.iq.com/play/abc')?.name).toBe('iQIYI');
    expect(findService('https://tv.apple.com/show/x')?.name).toBe('Apple TV');
    expect(findService('https://bit.ly/xyz', 'netflix')?.name).toBe('Netflix');
    expect(findService('https://bit.ly/xyz', 'Disney Plus')?.name).toBe('Disney+');
    // The hostname wins over a misleading name.
    expect(findService('https://www.youtube.com/@MuseAsia', 'Netflix')?.name).toBe('YouTube');
    expect(findService('https://example.org', 'My site')).toBeNull();
  });

  it('serviceOf groups a link under its service, or its hostname when unknown', () => {
    expect(serviceOf('https://www.netflix.com/title/1')).toBe('Netflix');
    expect(serviceOf('https://bit.ly/x', 'Netflix')).toBe('Netflix');
    expect(serviceOf('https://www.example.org/a', 'My site')).toBe('example.org');
  });

  it('carries the official logo where Simple Icons has one', () => {
    expect(findService('https://netflix.com')?.icon?.hex).toBe('E50914');
    expect(findService('https://wetv.vip')?.icon).toBeNull();
  });
});
