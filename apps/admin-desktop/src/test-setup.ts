import '@testing-library/jest-dom/vitest';
// Wie der Platzhalter in index.html: Module lesen die Adresse schon beim Laden.
(globalThis as Record<string, unknown>).__C360_ENV__ ??= {};
