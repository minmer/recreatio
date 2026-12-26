/**
 * 2026-12-26 — THE ONE SWITCH of cutting a large world and joining two again (documentation/COGITA-WORLDS.md, 4d). `false`: the page in "Set up"
 * shows the preview and the trial, and no button that changes anything. What was cut already goes on working: `settings.from` and `movedTo`
 * are always read.
 */
export const OFFERED: { readonly cut: boolean; readonly join: boolean } = { cut: true, join: true };
