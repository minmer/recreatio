/** Harness: the earlier states of an entry come from the page (`window.__versions`), not from the service. */
export const loadVersions = async (_library: string, entry: string): Promise<unknown> => (window as unknown as { __versions(id: string): unknown }).__versions(entry);
export const openVersion = async (): Promise<null> => null;
