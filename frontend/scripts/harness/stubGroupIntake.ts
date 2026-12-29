/** For `groupHome.tsx`: whoever leads holds the key to the answers of the made-up group; everything else is the real module. */
export * from '../../src/app/forms/intake.ts';
export const openIntakePrivate = async (): Promise<Uint8Array | null> => (await (window as any).__intake).priv;
