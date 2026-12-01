// Asks the browser to keep this site's storage (decks, media, unsaved reviews) rather than clear
// it when space runs low or the site goes unused (council R22). Phones may say no; the app works
// either way.
export async function askPersistentStorage(): Promise<boolean> {
  const storage = globalThis.navigator?.storage;
  if (!storage?.persist) return false;
  try {
    return (await storage.persisted?.()) || (await storage.persist());
  } catch {
    return false;
  }
}
