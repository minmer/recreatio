import { viewPath } from '../routes';

/** "Helpers" in the account; with twelve digits behind it a helper comes straight from the QR code of a new device. */
export const HELPERS_PAGE = 'pomocnicy';
export const helpersPath = (digits?: string): string => viewPath('account', digits === undefined ? HELPERS_PAGE : `${HELPERS_PAGE}/${digits}`);
/** The link that asks somebody to help. Its secret stands behind the #: the service never gets it. */
export const invitePath = (secret: string): string => `${location.origin}${location.pathname}#/pomoc/${secret}`;
