/** 2026-12-26 — the media store of the harness for lessons: every file is one drawn picture (SVG, made here), nothing goes over the network. */
export * from '../../src/app/cogita/media/mediaStore';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="#24344f"/><rect y="560" width="1200" height="240" fill="#6b4f3a"/>'
  + '<rect x="700" y="90" width="330" height="330" fill="#0f1a2e" stroke="#c9a66b" stroke-width="18"/><circle cx="940" cy="190" r="42" fill="#f4e9c1"/>'
  + '<rect x="230" y="430" width="520" height="34" fill="#9c7350"/><rect x="260" y="464" width="26" height="200" fill="#7d5a3d"/><rect x="694" y="464" width="26" height="200" fill="#7d5a3d"/>'
  + '<rect x="380" y="330" width="190" height="100" rx="10" fill="#b23a48"/><rect x="464" y="330" width="22" height="100" fill="#f4e9c1"/><circle cx="300" cy="400" r="28" fill="#f2b84b"/></svg>';
const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export const mediaSource = async (): Promise<{ url: string; release(): void }> => ({ url, release: () => undefined });
