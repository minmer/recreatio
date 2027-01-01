/** PASSAGES — a file of its own, because every save asks it (`refs/publicOnly.ts`). */

/** The entries addresses inside a text lead to (`[words](#/passage/…)`): a public text may not carry a narrow one. */
export const passageIdsIn = (text: string): string[] => [...new Set([...text.matchAll(/#\/passage\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi)].map((m) => m[1]!.toLowerCase()))];
