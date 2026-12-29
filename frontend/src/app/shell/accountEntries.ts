/**
 * THE ENTRIES OF THE ACCOUNT, ONCE: the account menu (computer and phone) and the account page show these, in this order.
 */

import { IMPORT_ADDRESS } from '../importPage/held';
import { viewPath } from '../routes';
import type { IconName } from '../ui/icons';

export type AccountEntryId = 'account' | 'notifications' | 'language' | 'appearance' | 'security' | 'storage' | 'aiAccess' | 'import' | 'tools';

export interface AccountEntry { readonly id: AccountEntryId; readonly icon: IconName; readonly label: string; readonly href: string }

/** The address of "More tools" below the account. */
export const TOOLS = 'narzedzia';

/* Labels are keys: translated where they are drawn. */
export const ACCOUNT_ENTRIES: readonly AccountEntry[] = [
  { id: 'account', icon: 'user', label: 'shell.account.account', href: viewPath('account') },
  { id: 'notifications', icon: 'bell', label: 'shell.account.notifications', href: viewPath('account', 'widok') },
  { id: 'language', icon: 'globe', label: 'i18n.title', href: viewPath('account', 'jezyk') },
  { id: 'appearance', icon: 'eye', label: 'appearance.title', href: viewPath('account', 'wyglad') },
  { id: 'security', icon: 'shield', label: 'shell.account.security', href: viewPath('account', 'bezpieczenstwo') },
  { id: 'storage', icon: 'phone', label: 'device.storage.title', href: viewPath('account', 'urzadzenie') },
  { id: 'aiAccess', icon: 'key', label: 'shell.account.aiAccess', href: viewPath('account', 'dostep-ai') },
  { id: 'import', icon: 'upload', label: 'importPage.title', href: IMPORT_ADDRESS },
  { id: 'tools', icon: 'settings', label: 'connected.tools.title', href: viewPath('account', TOOLS) }
];
