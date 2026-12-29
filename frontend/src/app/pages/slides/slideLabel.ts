/* How a slide is called in the menu. Apart from `PageSlides`, so that a page without slides does not load the deck. */

import type { DraftPart } from '../page';
import { text } from '../part';
import { partLabel } from '../parts/catalog';
import { readSlide } from './slides';

/** Its own name, else the title of the module, else its kind. */
export const slideLabelOf = (part: DraftPart): string =>
  readSlide(part.layout).label || text(part.config, 'title') || partLabel(part.kind);
