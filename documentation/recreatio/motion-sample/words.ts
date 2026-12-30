/** The German words of the engines, from the app's own language files (`build.mjs` puts them in). */
import { registerLang, setAppLang } from '@app/core/i18n';
import german from 'sample:german';

registerLang('de', german);
setAppLang('de', false);
