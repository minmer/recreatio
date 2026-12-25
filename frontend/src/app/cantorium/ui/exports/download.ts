/**
 * 2026-12-25 — A FILE TO THE PERSON'S DISK: every export of the Cantorium leaves the browser only this way (a download the person
 * starts; nothing goes to the service unsealed). A test page may listen (`cantorium:download`) to see what would be saved, and keep
 * it from the disk (`preventDefault()`). Browser glue.
 */

/** Save `blob` as `name` (an object URL on a link, clicked, freed after a moment). */
export function saveFile(blob: Blob, name: string): void {
  const seen = new CustomEvent('cantorium:download', { detail: { name, size: blob.size, type: blob.type, blob }, cancelable: true });
  if (!window.dispatchEvent(seen)) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
