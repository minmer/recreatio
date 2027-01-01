/**
 * WHAT COUNTS AS WRITING: the requests that put words, pictures or files where other people meet them, or that make something public.
 * Before the first of them a person agrees to the terms (`gate.ts`); everything else goes on without a question.
 *
 * A pattern: the method, then the address without `/api`; `*` is one part of it, `**` the rest. Every changing request of the service stands
 * in one of the two lists: `scripts/app-agreement-check.mjs` reads the routes of `backend/Api` and fails for one that stands in none or in
 * both, and for a pattern that no route answers to. A new route is therefore a decision somebody has to make here.
 */

export const WRITING: readonly string[] = [
  /* Conversations: a message, a changed one, a file, a topic, a new conversation. */
  'POST /workspace/chat/*/messages', 'POST /seat/*/chat/*/messages', 'POST /links/chat/*/messages',
  'POST /workspace/chat/message/*/edit', 'POST /seat/*/chat/message/*/edit',
  'POST /workspace/chat/*/attachments', 'POST /seat/*/chat/*/attachments',
  'PUT /workspace/chat/*/scheduled/*', 'PUT /seat/*/chat/*/scheduled/*',
  'POST /workspace/chat/*/topics', 'POST /seat/*/chat/*/topics', 'POST /workspace/chat/topic/*',
  'POST /workspace/chats', 'POST /links/chats',
  /* A question to a group, a form, an entry in one. */
  'POST /area/*/ask', 'POST /area/*/entry', 'POST /area/*/entry/answers', 'POST /seat/*/entry/*/answers', 'POST /area/*/going/*', 'POST /seat/*/going/*/*',
  'POST /seat/*/ask/*', 'POST /form/*/submit', 'POST /seat/*/submission',
  'POST /workspace/part/*/entry', 'POST /workspace/registration/*/values',
  /* Pages, their parts, menus and pictures. */
  'PUT /workspace/page/**', 'PUT /workspace/page-logic/**', 'PUT /workspace/page-look/**', 'PUT /workspace/page-subject/**', 'PUT /workspace/parts',
  'POST /workspace/subpage', 'POST /workspace/menu', 'POST /workspace/module', 'POST /workspace/module/*', 'POST /workspace/page-image/**',
  /* Forms while they are made. */
  'POST /workspace/part/*/field', 'POST /workspace/field/*', 'POST /workspace/part/*/config', 'POST /workspace/part/*/design', 'POST /workspace/part/*/steps',
  'POST /workspace/part/*/virtual', 'POST /workspace/virtual/*', 'POST /workspace/form-groups', 'POST /workspace/form-group/*',
  /* Calendars, appointments, bookings one offers, intentions, tasks. */
  'POST /workspace/calendar', 'POST /workspace/calendar/*/doc', 'POST /workspace/calendar/*/item', 'POST /workspace/calendar/*/settings',
  'POST /workspace/area/*/item', 'POST /workspace/item/*', 'POST /workspace/item/*/occurrence', 'POST /workspace/item/*/program',
  'POST /workspace/item/*/record', 'POST /workspace/item/*/values', 'POST /workspace/record/*',
  'POST /workspace/resource', 'POST /workspace/resource/*',
  'POST /workspace/mass/*/intention', 'POST /workspace/intention/*',
  'POST /workspace/tasks', 'POST /workspace/task/*',
  /* Groups: a new one, its name and what it says about itself, an event and its place in a list. */
  'POST /workspace/area', 'POST /workspace/groups', 'POST /workspace/area/*/name', 'POST /workspace/area/*/profile', 'POST /workspace/area/*/public',
  'POST /workspace/area/*/setup', 'POST /workspace/area/*/entry/version', 'POST /workspace/area/*/event', 'POST /workspace/event/*/listing', 'POST /workspace/listing/*/*',
  'POST /workspace/area/*/addresses', 'PUT /workspace/household/*',
  /* Library, Scriptorium, worlds, Cantorium: entries, files, publishing. */
  'POST /workspace/libraries', 'POST /workspace/library/*', 'PUT /workspace/library/*/entry/*', 'POST /workspace/library/*/entries/save',
  'POST /workspace/library/*/entries/save/stage', 'POST /workspace/library/save-together',
  'PUT /workspace/library/*/file/*', 'PUT /workspace/library/*/media/*/part/*', 'POST /workspace/library/*/publish', 'POST /workspace/publish/address',
  'POST /workspace/library/*/voices', 'POST /workspace/library/*/review/notes', 'POST /workspace/library/*/rights',
  /* The phone: a text message sent through it, a file shared by a link. */
  'POST /workspace/phone/*/outbox', 'PUT /workspace/phone/*/share/*', 'PUT /workspace/phone/*/share/*/part/*'
];

/** Never asked for, and why. Only the check reads this list. */
export const QUIET: readonly (readonly [why: string, patterns: readonly string[]])[] = [
  ['the agreement itself', ['POST /agreement', 'POST /seat/*/agreement']],
  ['signing in, the account, its keys and its devices', [
    'POST /auth/**', 'POST /workspace/key', 'DELETE /workspace/key', 'POST /workspace/key/mode', 'POST /workspace/sign-in/close', 'POST /workspace/sign-in/empty',
    'POST /notify/push-token', 'POST /workspace/notify-devices', 'DELETE /workspace/notify-devices/*', 'POST /workspace/notifications/seen',
    'POST /oauth/**', 'POST /links/keys', 'POST /links/person', 'POST /links/chat/*',
    'POST /seat/*/identity', 'POST /seat/*/identity/reseal', 'POST /seat/*/name', 'POST /seat/*/bind', 'POST /seat/*/check', 'POST /seat/*/confirm', 'POST /seat/*/claim',
    'POST /seat/*/rotate', 'POST /seat/*/verify', 'POST /seat/*/renewal', 'POST /seat/*/take', 'POST /seat/*/holder-link', 'POST /workspace/seat/*/own-link']],
  ['settings, and what somebody has seen', [
    'POST /workspace/state', 'PUT /workspace/chat-preferences', 'PUT /workspace/chat/*/preferences', 'PUT /seat/*/chat/*/preferences', 'PUT /workspace/chat/*/policy',
    'POST /workspace/online', 'POST /seat/*/chat/*/online', 'POST /workspace/chat/*/read', 'POST /workspace/chat/*/seen', 'POST /seat/*/chat/*/seen',
    'POST /workspace/chat/*/typing', 'POST /seat/*/chat/*/typing', 'POST /workspace/chat/*/marks', 'POST /seat/*/chat/*/marks']],
  ['protecting oneself: no new conversation with a person, and lifting it', ['POST /workspace/contact-rules', 'DELETE /workspace/contact-rules/*']],
  ['taking something away, or bringing back what stood there', [
    'POST /workspace/area/*/delete', 'POST /workspace/area/*/drop', 'POST /workspace/area/*/archive', 'POST /workspace/item/*/delete', 'POST /workspace/calendar-doc/*/delete',
    'POST /workspace/record/*/delete', 'POST /workspace/task/*/archive', 'POST /workspace/chat/message/*/delete', 'POST /seat/*/chat/message/*/delete',
    'POST /workspace/chat/message/*/restore', 'POST /seat/*/chat/message/*/restore', 'DELETE /workspace/chat/*/scheduled/*', 'DELETE /seat/*/chat/*/scheduled/*',
    'DELETE /workspace/chat/*', 'POST /workspace/field/*/remove', 'POST /workspace/field/*/restore', 'POST /workspace/registration/*/hide', 'POST /workspace/registration/*/remove',
    'DELETE /workspace/library/*', 'DELETE /workspace/library/*/entry/*', 'POST /workspace/library/*/entries/remove', 'POST /workspace/library/*/forget',
    'POST /workspace/library/*/files/remove', 'DELETE /workspace/library/*/file/*', 'DELETE /workspace/library/*/file/*/public', 'POST /workspace/library/voices/withdraw',
    'POST /workspace/intention/*/delete', 'DELETE /workspace/module/*', 'DELETE /workspace/form-group/*', 'POST /workspace/bin', 'POST /workspace/bin/back',
    'DELETE /workspace/page-image-file/*', 'POST /workspace/address/*/delete', 'POST /workspace/household/*/delete',
    'POST /workspace/area/*/entry/clear', 'DELETE /workspace/phone/**', 'DELETE /share-device', 'DELETE /share-device/share/*', 'POST /workspace/phone/*/outbox/*/cancel']],
  ['who may do what', [
    'POST /workspace/area/*/grant', 'POST /workspace/area/*/guest', 'POST /workspace/area/*/level', 'POST /workspace/area/*/entry', 'POST /workspace/area/*/entry/let-in',
    'POST /area/*/entry/agree', 'POST /area/*/entry/leave', 'POST /seat/*/entry/*/agree', 'POST /seat/*/entry/*/leave', 'POST /seat/*/entry/*/shown', 'POST /workspace/invite/*/asks',
    'POST /area/*/entry/shown', 'POST /workspace/area/*/entry/parts', 'POST /area/*/going/*/nothing', 'POST /seat/*/going/*/*/nothing', 'POST /area/*/going/*/keep', 'POST /seat/*/going/*/*/keep',
    'POST /workspace/area/*/renew', 'POST /workspace/area/*/seat-level', 'POST /workspace/area/*/parent', 'POST /workspace/area/*/move-check',
    'POST /workspace/area/*/intake', 'POST /workspace/area/*/intake/holders', 'POST /workspace/area/*/import-keys', 'POST /workspace/area/*/names',
    'POST /workspace/audience/*/*/forms', 'POST /workspace/chat/*/seats', 'POST /workspace/item/*/people', 'POST /workspace/item/*/handover',
    'POST /workspace/part/*/members/**', 'POST /workspace/part/*/rewrap', 'POST /workspace/part/*/linkcheck', 'POST /workspace/form/*/questions-area',
    'POST /workspace/virtual/*/instances', 'POST /workspace/virtual/*/mirror', 'POST /workspace/virtual/*/release',
    'POST /workspace/seat/*/relink', 'POST /workspace/seat/*/revoke', 'POST /workspace/seat/*/let-go', 'POST /workspace/seat/*/back', 'POST /workspace/seat/*/intake-key', 'POST /workspace/seats/names',
    'POST /workspace/person/**', 'POST /workspace/grants/held', 'POST /workspace/roles', 'POST /workspace/roles/**', 'DELETE /workspace/roles/**',
    'POST /workspace/invites', 'POST /workspace/invite/redeem', 'POST /workspace/invite/*/aim', 'POST /workspace/invite/*/revoke',
    'POST /workspace/slug/**', 'POST /workspace/alias', 'POST /workspace/domain']],
  ['who answers for the data, and reports', [
    'POST /workspace/controllers', 'POST /workspace/controller/**', 'POST /workspace/area/*/controller', 'POST /workspace/attachment/**',
    'POST /report', 'POST /report/status', 'POST /workspace/report/**', 'POST /workspace/takedown/*/objection', 'POST /workspace/record-check/**']],
  ['what another request has begun: a file put together, moved or sealed again', [
    'POST /workspace/library/*/media/*/finish', 'POST /workspace/phone/*/share/*/finish', 'POST /workspace/library/*/area-rule', 'POST /workspace/library/*/entry/*/move',
    'POST /workspace/library/move-together', 'PUT /workspace/page-seal/**', 'POST /workspace/page-files-confirm/**', 'POST /workspace/page-image-file/*/open',
    'PUT /workspace/page-image-file/*/sealed', 'PUT /workspace/library/*/review/key', 'POST /workspace/library/*/review/holds',
    'POST /workspace/chat/*/scheduled/*/now', 'POST /seat/*/chat/*/scheduled/*/now', 'POST /workspace/chat/*/topic/collect']],
  ['where the service may fetch a passage from: set by its operator alone', [
    'PUT /workspace/fetch-sources/*', 'DELETE /workspace/fetch-sources/*', 'POST /workspace/fetch-sources/*/check']],
  ['a question that carries a body', ['POST /workspace/library/*/entries/pick', 'POST /seat/*/library/*/entries/pick', 'POST /addresses/normalize']],
  ['a tick, a place, an answer to a day: no words of one\'s own', [
    'POST /resource/**', 'POST /workspace/resource/*/add', 'POST /workspace/resource/*/close', 'POST /workspace/claim/**',
    'POST /workspace/task/*/done', 'POST /workspace/task/*/skip', 'POST /workspace/task/*/undone', 'POST /verify/*',
    'POST /workspace/registration/*/check', 'POST /workspace/registration/*/presence', 'POST /workspace/registration/*/step', 'POST /workspace/registration/*/task',
    'POST /seat/*/presence', 'POST /seat/*/step', 'POST /seat/*/task']],
  ['learning, alone and in a class, and showing something that stands there', [
    'PUT /workspace/library/*/entry/*/live',
    'POST /workspace/learn/**', 'POST /seat/*/learn/**', 'POST /cogita/**', 'DELETE /cogita/play/*', 'PUT /cogita/session/*/file/*/*', 'POST /workspace/cogita/**', 'DELETE /workspace/cogita/session/*']],
  ['done by a device by itself: the archive of text messages, contacts, lamps, measurements, the copy an assistant may read', [
    'POST /workspace/phone/archives', 'POST /workspace/phone/*/sms/**', 'POST /workspace/phone/*/contacts', 'PUT /workspace/phone/*/contact/*', 'PUT /workspace/phone/*/file/*',
    'PUT /workspace/phone/*/lamp/*', 'POST /workspace/phone/*/share-devices', 'PUT /share-device/share/*',
    'POST /workspace/phone/*/outbox/*/close', 'POST /workspace/phone/*/outbox/*/done', 'POST /workspace/phone/*/outbox/*/take', 'POST /telemetry/map',
    'POST /workspace/area/*/ai-access', 'POST /workspace/area/*/ai-access/**', 'PUT /workspace/area/*/ai-access/**', 'DELETE /workspace/area/*/ai-access/*',
    'POST /ai/upload/*', 'POST /workspace/ai-connections/**', 'DELETE /workspace/ai-connections/**']]
];

const parts = (path: string): readonly string[] => path.split('/').filter((p) => p !== '');

/** Does this request answer to the pattern? */
export function matches(pattern: string, method: string, path: string): boolean {
  const cut = pattern.indexOf(' ');
  if (pattern.slice(0, cut) !== method) return false;
  const want = parts(pattern.slice(cut + 1)), has = parts(path);
  const open = want[want.length - 1] === '**';
  if (open ? has.length < want.length : has.length !== want.length) return false;
  return want.every((w, i) => w === '*' || w === '**' || w === has[i]);
}

/** Is this the kind of request a person agrees to the terms for first? `path`: as `call()` takes it, a question behind it does not count. */
export function isWriting(method: string, path: string): boolean {
  const m = method.toUpperCase(), p = path.split('?')[0]!;
  /* `POST /workspace/library/save-together` and `/move-together` stand where a library's id stands: what is named wins over `*`. */
  if (m === 'POST' && p === '/workspace/library/move-together') return false;
  return WRITING.some((one) => matches(one, m, p));
}
