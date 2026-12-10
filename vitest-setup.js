import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Mock window.matchMedia (absent in `@vitest-environment node` tests). A plain function, not a
// vi.fn: Vitest 4's spyOn reuses an existing mock, so a test's mockImplementation would outlive
// restoreAllMocks and leak into the next test.
if (typeof window !== 'undefined') Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(), // deprecated
    removeListener: vi.fn(), // deprecated
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }),
});

// jsdom has no scrollIntoView; Bits UI calls it when it highlights list items.
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function () {};
}

// jsdom has no img.decode; pages decode covers ahead.
if (typeof HTMLImageElement !== 'undefined' && !HTMLImageElement.prototype.decode) {
  HTMLImageElement.prototype.decode = function () { return Promise.resolve(); };
}

// Mock IntersectionObserver
global.IntersectionObserver = vi.fn(function () {
  // A function (not an arrow) so `new IntersectionObserver()` works: Vitest 4+ mocks are only
  // constructible from function or class implementations. Bits UI news one up.
  return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
});

// Mock ResizeObserver
global.ResizeObserver = vi.fn(function () {
  // A function (not an arrow) so `new ResizeObserver()` works: Vitest 4+ mocks are only
  // constructible from function or class implementations. Bits UI news one up.
  return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
});
