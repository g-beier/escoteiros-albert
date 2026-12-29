import { afterEach, beforeEach, expect, vi } from "vitest";

// Key repetida entre irmãos só aparece no console do React: aqui ela derruba o teste que renderizou (os PDFs, sobretudo).
let duplicates: string[] = [];
beforeEach(() => {
  duplicates = [];
  const original = console.error;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes("two children with the same key")) duplicates.push(String(args[1]));
    else original(...args);
  });
});
afterEach(() => {
  vi.mocked(console.error).mockRestore();
  expect(duplicates, "keys repetidas entre irmãos").toEqual([]);
});
