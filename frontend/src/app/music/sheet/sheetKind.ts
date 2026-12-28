/** 2026-12-28 — how a file of sheet music can be shown as pages (`sheetPages.ts`); `none`: notation data (MusicXML, MIDI), which this app has no drawing for. Pure. */
export type SheetKind = 'pdf' | 'image' | 'none';
export const sheetKind = (mime: string, name = ''): SheetKind =>
  mime === 'application/pdf' || /\.pdf$/i.test(name) ? 'pdf' : /^image\/(?:png|jpe?g|webp|gif|avif|bmp|svg\+xml)$/.test(mime) || (!mime.includes('/') && /\.(?:png|jpe?g|webp|gif)$/i.test(name)) ? 'image' : 'none';
