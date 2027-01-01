/** MY OWN WORKS — the two addresses. Light: the links load this and nothing else. */
import { viewPath } from '../../routes';

/** On the shelf: `#/workspace/library/polka/moje`. */
export const OWN_WORKS = 'moje';
export const ownWorksPath = (): string => viewPath('library', 'polka', OWN_WORKS);
/** Passages of my texts that could be connected with sources: of all texts, or of one. */
export const CONNECT = 'polaczenia';
export const connectPath = (entry = ''): string => (entry === '' ? viewPath('library', CONNECT) : viewPath('library', CONNECT, entry));
