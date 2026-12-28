import { t } from '../../../core/i18n';
import { isBuiltIn, type TemplateBook } from '../../../pages/motion/scene/scheme/templates';

/** 1 simple, 2 closer, 3 in full. */
export const depthWord = (depth: number): string => t(depth <= 1 ? 'boards.depth.one' : depth === 2 ? 'boards.depth.two' : 'boards.depth.three');
/** The name of a form: of the built-in ones in the language of the app, of a base's own as it was given. */
export const formWord = (book: TemplateBook, form: string): string => (isBuiltIn(form) ? t(`scheme.form.${form}`) : book(form)?.name ?? form);
/** The word of the entrance in the address of a base. */
export const BOARDS_WORD = 'tablice';
/** "The language of the boards", beneath it. */
export const LANGUAGE_WORD = 'jezyk';
