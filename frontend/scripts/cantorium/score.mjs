/**
 * 2026-12-25 — CHECKS OF THE SHARED SCORE CORE (area `score` of `app-cantorium-check.mjs`; documentation/MUSIC.md): the fixtures in
 * `scripts/fixtures/music/` read as MusicXML and as .mxl (counts of parts, voices, notes and lyrics written from the fixtures
 * themselves), ties merged in `timedNotes`, the tempo change exact (seconds ↔ quarters round trip), the 4/4 → 3/4 change, the pickup
 * "0", syllabic and melisma, grace notes, triplets, chords, `<forward>`; robustness (unknown elements, comments, CDATA, entities,
 * DOCTYPE, odd attribute order, timewise, UTF-16); speed on a generated 200-bar 8-part score; the guide synth's pitch (±2 ct by
 * autocorrelation at A4 = 440 and 442), the click on the beats (±1 sample) with a count-in; the MIDI writer read back by a small
 * reader written here (notes, times ±1 ms, bends).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const AREA = 'score';

/** Normalized autocorrelation pitch of `x` (Hz): the first lag whose peak is within 5 % of the best, refined by a parabola. */
function acfPitch(x, sr, from, to) {
  const seg = x.subarray(Math.round(from * sr), Math.round(to * sr));
  const minLag = Math.floor(sr / 2000);
  const maxLag = Math.ceil(sr / 50);
  const n = seg.length - maxLag;
  const r = new Float64Array(maxLag + 2);
  let e0 = 0;
  for (let i = 0; i < n; i++) e0 += seg[i] * seg[i];
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let s = 0;
    let e1 = 0;
    for (let i = 0; i < n; i++) { s += seg[i] * seg[i + lag]; e1 += seg[i + lag] * seg[i + lag]; }
    r[lag] = s / Math.sqrt(e0 * e1);
  }
  let best = 0;
  for (let lag = minLag + 1; lag <= maxLag; lag++) best = Math.max(best, r[lag]);
  for (let lag = minLag + 1; lag <= maxLag; lag++) {
    if (r[lag] >= 0.95 * best && r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1]) {
      const a = r[lag - 1];
      const b = r[lag];
      const c = r[lag + 1];
      const shift = (0.5 * (a - c)) / (a - 2 * b + c);
      return sr / (lag + shift);
    }
  }
  return NaN;
}

/** Sample indices where sound starts after silence. */
function onsets(x, threshold) {
  const out = [];
  let quiet = true;
  let silentRun = 1000;
  for (let i = 0; i < x.length; i++) {
    const v = Math.abs(x[i]);
    if (v === 0) { silentRun++; if (silentRun > 50) quiet = true; continue; }
    if (quiet && v > threshold) { out.push(i); quiet = false; }
    silentRun = 0;
  }
  return out;
}

/** A tiny Standard MIDI File reader: tracks of events (running status, meta, sysex skipped). */
function readMidi(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  if (tag(0) !== 'MThd') throw new Error('no MThd');
  const format = dv.getUint16(8);
  const count = dv.getUint16(10);
  const division = dv.getUint16(12);
  let p = 8 + dv.getUint32(4);
  const vlq = () => { let v = 0; for (;;) { const b = bytes[p++]; v = v * 128 + (b & 0x7f); if ((b & 0x80) === 0) return v; } };
  const tracks = [];
  for (let t = 0; t < count; t++) {
    if (tag(p) !== 'MTrk') throw new Error('no MTrk');
    const end = p + 8 + dv.getUint32(p + 4);
    p += 8;
    const events = [];
    let tick = 0;
    let status = 0;
    while (p < end) {
      tick += vlq();
      const b = bytes[p];
      if (b === 0xff) { const type = bytes[p + 1]; p += 2; const len = vlq(); events.push({ tick, meta: type, data: bytes.subarray(p, p + len) }); p += len; }
      else if (b === 0xf0 || b === 0xf7) { p++; p += vlq(); }
      else {
        if (b & 0x80) { status = b; p++; }
        const hi = status & 0xf0;
        const n = hi === 0xc0 || hi === 0xd0 ? 1 : 2;
        events.push({ tick, type: hi, ch: status & 0x0f, d1: bytes[p], d2: n === 2 ? bytes[p + 1] : 0 });
        p += n;
      }
    }
    tracks.push(events);
  }
  // Tempo map from track 0 → seconds of a tick.
  const tempo = tracks[0].filter((e) => e.meta === 0x51).map((e) => ({ tick: e.tick, us: (e.data[0] << 16) | (e.data[1] << 8) | e.data[2] }));
  if (tempo.length === 0 || tempo[0].tick > 0) tempo.unshift({ tick: 0, us: 500000 });
  const seconds = (tick) => {
    let s = 0;
    for (let i = 0; i < tempo.length; i++) {
      const next = tempo[i + 1]?.tick ?? Infinity;
      const upto = Math.min(tick, next);
      if (upto > tempo[i].tick) s += ((upto - tempo[i].tick) * tempo[i].us) / 1e6 / division;
      if (tick <= next) break;
    }
    return s;
  };
  const out = tracks.map((events) => {
    const name = events.find((e) => e.meta === 0x03);
    const notes = [];
    const open = new Map();
    const bend = new Array(16).fill(8192);
    const cc = new Map();
    for (const e of events) {
      if (e.type === 0xe0) bend[e.ch] = e.d1 | (e.d2 << 7);
      else if (e.type === 0xb0) { const list = cc.get(e.ch) ?? []; list.push([e.d1, e.d2]); cc.set(e.ch, list); }
      else if (e.type === 0x90 && e.d2 > 0) open.set(`${e.ch}:${e.d1}`, { ch: e.ch, key: e.d1, vel: e.d2, start: seconds(e.tick), bend: bend[e.ch] });
      else if (e.type === 0x80 || (e.type === 0x90 && e.d2 === 0)) {
        const o = open.get(`${e.ch}:${e.d1}`);
        if (o !== undefined) { open.delete(`${e.ch}:${e.d1}`); notes.push({ ...o, end: seconds(e.tick) }); }
      }
    }
    return { name: name === undefined ? '' : new TextDecoder().decode(name.data), notes, cc };
  });
  return { format, division, tracks: out };
}

/** The bend range a channel set by RPN 0 (semitones), or NaN. */
function bendRange(ccList) {
  let rpn = [-1, -1];
  for (const [c, v] of ccList ?? []) {
    if (c === 101) rpn = [v, rpn[1]];
    else if (c === 100) rpn = [rpn[0], v];
    else if (c === 6 && rpn[0] === 0 && rpn[1] === 0) return v;
  }
  return NaN;
}

/** A generated partwise score: `bars` measures × `parts` parts of eight eighth notes with lyrics. */
function bigScore(bars, parts) {
  const steps = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<score-partwise version="4.0">', '<part-list>'];
  for (let p = 1; p <= parts; p++) out.push(`<score-part id="P${p}"><part-name>Part ${p}</part-name></score-part>`);
  out.push('</part-list>');
  for (let p = 1; p <= parts; p++) {
    out.push(`<part id="P${p}">`);
    for (let m = 1; m <= bars; m++) {
      out.push(`<measure number="${m}">`);
      if (m === 1) out.push('<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>100</per-minute></metronome></direction-type><sound tempo="100"/></direction>');
      for (let k = 0; k < 8; k++) {
        const s = steps[(m + k + p) % 7];
        out.push(`<note><pitch><step>${s}</step><octave>${4 + ((k + p) % 2)}</octave></pitch><duration>1</duration><voice>1</voice><type>eighth</type><stem>up</stem><beam number="1">continue</beam><lyric number="1"><syllabic>${k % 2 === 0 ? 'begin' : 'end'}</syllabic><text>la${k}</text></lyric></note>`);
      }
      out.push('</measure>');
    }
    out.push('</part>');
  }
  out.push('</score-partwise>');
  return out.join('\n');
}

const ROBUST = `<?xml version='1.0' encoding='UTF-8' standalone='no'?>
<?xml-stylesheet type="text/xsl" href="x.xsl"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd" [
  <!ENTITY own "x">
  <!-- a comment with <tags> inside the subset -->
]>
<score-partwise version='3.1'>
  <!-- comment before the work -->
  <work><work-title>R&amp;B &#x105;&#261; &quot;q&quot;</work-title></work>
  <x:vendor-ext xmlns:x="urn:x"><x:data a="1"/></x:vendor-ext>
  <part-list>
    <score-part id='DR'><part-name>Perc&#x105;</part-name></score-part>
    <score-part id="P1" xml:lang="pl"><part-name><![CDATA[Głos <1>]]></part-name></score-part>
  </part-list>
  <part id="DR">
    <measure width="90" implicit="no" number="1">
      <attributes><divisions>1</divisions><clef><sign>percussion</sign></clef></attributes>
      <note><unpitched><display-octave>4</display-octave><display-step>F</display-step></unpitched><duration>4</duration><voice>1</voice></note>
    </measure>
  </part>
  <part id="P1">
    <measure number = "1" width="120">
      <unknown-element some="thing"><nested><deeper/></nested>text</unknown-element>
      <attributes><divisions>2</divisions><time><beat-type>4</beat-type><beats>4</beats></time></attributes>
      <note color="#000000" default-x="10">
        <!-- a comment inside a note -->
        <pitch><octave>4</octave><alter>-1</alter><step>B</step></pitch>
        <duration>4</duration>
        <tie type = "start" />
        <voice>1</voice>
        <lyric name="verse" number="1"><syllabic>begin</syllabic><text>R&amp;B</text><elision>_</elision><syllabic>end</syllabic><text><![CDATA[za<ż>]]></text></lyric>
        <lyric number="2"><syllabic>single</syllabic><text>verse two</text></lyric>
      </note>
      <note><pitch><step>B</step><alter>-1</alter><octave>4</octave></pitch><duration>4</duration><tie type="stop"/><voice>1</voice><lyric number="1"><text>&#x105;&own;</text></lyric></note>
    </measure>
  </part>
</score-partwise>`;

const TIMEWISE = `<?xml version="1.0" encoding="UTF-8"?>
<score-timewise version="4.0">
  <part-list><score-part id="P1"><part-name>A</part-name></score-part><score-part id="P2"><part-name>B</part-name></score-part></part-list>
  <measure number="1">
    <part id="P1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice></note></part>
    <part id="P2"><attributes><divisions>1</divisions></attributes><note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice></note><note><pitch><step>F</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice></note></part>
  </measure>
  <measure number="2">
    <part id="P1"><note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice></note></part>
    <part id="P2"><note><rest/><duration>2</duration><voice>1</voice></note></part>
  </measure>
</score-timewise>`;

const PARTWISE_OF_TIMEWISE = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>A</part-name></score-part><score-part id="P2"><part-name>B</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1"><attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice></note></measure>
    <measure number="2"><note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration><voice>1</voice></note></measure>
  </part>
  <part id="P2">
    <measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice></note><note><pitch><step>F</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice></note></measure>
    <measure number="2"><note><rest/><duration>2</duration><voice>1</voice></note></measure>
  </part>
</score-partwise>`;

const errorOf = (fn) => { try { fn(); return 'no error'; } catch (e) { return e instanceof Error ? e.message : String(e); } };
const errorOfAsync = async (fn) => { try { await fn(); return 'no error'; } catch (e) { return e instanceof Error ? e.message : String(e); } };

export async function run(kit) {
  const A = kit.APP;
  const m = await kit.bundle(`
    export { parseMusicXml } from '${A}music/score/musicxml';
    export { readScoreFile } from '${A}music/score/mxl';
    export { secondsAt, quartersAt, beatOf, voicesOf, timedNotes, beatGrid, countIn } from '${A}music/score/tempo';
    export { renderGuide, renderClick, referenceTone } from '${A}music/score/guideSynth';
    export { encodeMidi } from '${A}music/score/midi';
  `, 'score');
  const rows = [];
  const R = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, name, value, unit, limit, ok));
  const dir = join(kit.FIXTURES, 'music');
  const quartetText = await readFile(join(dir, 'cantorium-quartet.musicxml'), 'utf8');
  const twoText = await readFile(join(dir, 'cantorium-two-voices.musicxml'), 'utf8');
  const mxlBytes = new Uint8Array(await readFile(join(dir, 'cantorium-quartet.mxl')));

  /* -- the quartet --------------------------------------------------------------------------------------------------------- */
  const q = m.parseMusicXml(quartetText);
  const voicesQ = m.voicesOf(q);
  const counts = (s) => s.parts.map((p) => p.voices.reduce((n, v) => n + v.notes.length, 0)).join('/');
  const lyricCounts = (s) => s.parts.map((p) => p.voices.reduce((n, v) => n + v.notes.filter((x) => x.lyric !== undefined).length, 0)).join('/');
  const timedCounts = (s) => m.voicesOf(s).map((v) => m.timedNotes(s, v.partId, v.voice).length).join('/');
  R('quartet: parts / voices', `${q.parts.length}/${voicesQ.length}`, '', '5/5', q.parts.length === 5 && voicesQ.length === 5);
  R('quartet: notes and rests per part (S/A/T/B/VP)', counts(q), '', '42/42/42/28/80', counts(q) === '42/42/42/28/80');
  R('quartet: lyrics per part', lyricCounts(q), '', '39/39/39/25/0', lyricCounts(q) === '39/39/39/25/0');
  R('quartet: timed notes (ties merged, rests out)', timedCounts(q), '', '40/40/40/25/75', timedCounts(q) === '40/40/40/25/75');
  const measuresOk = q.measures.length === 16 && q.length === 56 && q.measures[8].start === 32 && q.measures[8].length === 3;
  R('quartet: measures / length (quarters)', `${q.measures.length}/${q.length}`, '', '16/56, m. 9 at 32', measuresOk);
  const tempoOk = q.tempo.length === 2 && q.tempo[0].at === 0 && q.tempo[0].bpm === 92 && q.tempo[1].at === 32 && q.tempo[1].bpm === 76;
  R('quartet: tempo map', q.tempo.map((t) => `${t.at}:${t.bpm}`).join(' '), '', '0:92 32:76', tempoOk);
  const timesOk = q.times.length === 2 && q.times[0].beats === 4 && q.times[0].beatType === 4 && q.times[1].measure === 9 && q.times[1].at === 32 && q.times[1].beats === 3 && q.times[1].beatType === 4;
  R('quartet: time signatures', q.times.map((t) => `m${t.measure}@${t.at}:${t.beats}/${t.beatType}`).join(' '), '', 'm1@0:4/4 m9@32:3/4', timesOk);
  R('quartet: key', q.keys.map((k) => `${k.fifths} ${k.mode}`).join(','), '', '1 major', q.keys.length === 1 && q.keys[0].fifths === 1 && q.keys[0].mode === 'major');
  R('quartet: title / composer / lyricist', `${q.title} / ${q.composer} / ${q.lyricist}`, '', 'Wieczór — Kwartet próbny / Cantorium / Cantorium',
    q.title === 'Wieczór \u2014 Kwartet próbny' && q.composer === 'Cantorium' && q.lyricist === 'Cantorium');

  // The tempo change exactly: seconds of positions and the round trip.
  const s32 = (32 * 60) / 92;
  let worstTrip = 0;
  for (let x = -2; x <= 60; x += 0.137) worstTrip = Math.max(worstTrip, Math.abs(m.quartersAt(q, m.secondsAt(q, x)) - x));
  for (let t = 0; t <= 45; t += 0.0917) worstTrip = Math.max(worstTrip, Math.abs(m.secondsAt(q, m.quartersAt(q, t)) - t));
  const changeErr = Math.max(Math.abs(m.secondsAt(q, 32) - s32), Math.abs(m.secondsAt(q, 40) - (s32 + (8 * 60) / 76)), Math.abs(m.quartersAt(q, s32 + 0.5) - (32 + (0.5 * 76) / 60)));
  R('tempo change: seconds at the change and after (error)', changeErr, 's', '< 1e-9', changeErr < 1e-9);
  R('tempo: secondsAt ↔ quartersAt round trip (max error)', worstTrip, 'q/s', '< 1e-9', worstTrip < 1e-9);

  // Ties merged: S "lśni" from m. 8 over the bar line, the time and tempo change into m. 9; B over 4/5.
  const tS = m.timedNotes(q, 'P1', '1');
  const lsni = tS.find((n) => n.lyric === 'lśni');
  const lsniErr = lsni === undefined ? Infinity : Math.max(Math.abs(lsni.start - (28 * 60) / 92), Math.abs(lsni.end - (s32 + 60 / 76)), Math.abs(lsni.endQ - 33));
  R('ties: S m. 8→9 over the tempo and time change (end error)', lsniErr, 's', '< 1e-9', lsniErr < 1e-9);
  const tB = m.timedNotes(q, 'P4', '1');
  const bTie = tB.find((n) => Math.abs(n.startQ - 14) < 1e-9);
  R('ties: B m. 4→5 merged (end in quarters)', bTie?.endQ ?? NaN, 'q', '17', bTie !== undefined && Math.abs(bTie.endQ - 17) < 1e-9 && bTie.midi === 50);

  // Syllabic of one word and the melisma.
  const word = tS.slice(4, 7).map((n) => `${n.lyric}:${n.syllabic}`).join(' ');
  R('lyrics: one word „śpie-wa-my” (syllabic)', word, '', 'śpie:begin wa:middle my:end', word === 'śpie:begin wa:middle my:end');
  const sVoice = q.parts[0].voices[0].notes;
  const sno = sVoice.findIndex((n) => n.lyric?.text === 'sno');
  const melOk = sno >= 0 && sVoice[sno].lyric.extend === true && sVoice[sno + 1].lyric === undefined;
  const tSno = tS.findIndex((n) => n.lyric === 'sno');
  const melTimedOk = tSno >= 0 && tS[tSno + 1].lyric === undefined && tS[tSno + 1].syllabic === undefined && tS[tSno + 1].midi === 69;
  R('lyrics: extend over the melisma (score and timed)', `${melOk}/${melTimedOk}`, '', 'true/true', melOk && melTimedOk);

  // Transposing tenor at sounding pitch, its change of divisions, dynamics, percussion.
  const tenor = q.parts[2];
  const tT = m.timedNotes(q, 'P3', '1');
  const nadS = tS.filter((n) => n.lyric === 'nad').map((n) => n.startQ).join(',');
  const nadT = tT.filter((n) => n.lyric === 'nad').map((n) => n.startQ).join(',');
  R('tenor: transpose −12, sounding pitch, divisions 4 → 8', `${tenor.transpose} ${tT[0].midi} ${nadT}`, '', '-12 55 22,33', tenor.transpose === -12 && tT[0].midi === 55 && nadT === '22,33' && nadS === nadT);
  const dynOk = q.dynamics.length === 15 && q.dynamics.filter((d) => d.value === 'crescendo' && d.at === 16).length === 1 && q.dynamics.filter((d) => d.value === 'wedge-stop' && d.at === 24).length === 1;
  R('dynamics: marks (p×4 mf×5 f×4, wedge)', q.dynamics.length, '', '15, crescendo@16, wedge-stop@24', dynOk);
  const inForce = [tS[0].dynamic, tS.find((n) => n.startQ >= 16)?.dynamic, tS.find((n) => n.startQ >= 24)?.dynamic].join(' ');
  R('dynamics: in force on the notes (m. 1, 5, 7)', inForce, '', 'p mf f', inForce === 'p mf f');
  const vp = q.parts[4];
  const tV = m.timedNotes(q, 'P5', '1');
  const vpOk = vp.percussion && tV.every((n) => n.unpitched === true) && tV[0].midi === 65 && vp.voices[0].notes.find((n) => n.midi === 79)?.sound === 'Hi-hat' && vp.voices[0].notes.find((n) => n.midi === 65)?.sound === 'Kick';
  R('VP: percussion, unpitched, instrument sounds', `${vp.percussion} ${tV[0].midi} ${tV[0].unpitched}`, '', 'true 65 true, Kick / Hi-hat', vpOk);
  const b9 = m.beatOf(q, 33.5);
  R('beatOf: m. 9 at 33.5 q', `${b9.measure}/${b9.label}/${b9.beat}`, '', '9/9/2.5', b9.measure === 9 && b9.label === '9' && Math.abs(b9.beat - 2.5) < 1e-12);
  const ids = new Set(m.voicesOf(q).flatMap((v) => v.notes.map((n) => n.id)));
  const q2 = m.parseMusicXml(quartetText);
  const stable = JSON.stringify(q2) === JSON.stringify(q) && ids.size === 234 && q.parts[0].voices[0].notes[5].id === 'P1/1/5';
  R('note ids unique and stable across re-parse', ids.size, '', '234 ids, same score', stable);

  /* -- the two voices ------------------------------------------------------------------------------------------------------ */
  const two = m.parseMusicXml(twoText);
  const p1 = two.parts[0];
  const [v1, v2] = p1.voices;
  const t1 = m.timedNotes(two, 'P1', '1');
  const t2 = m.timedNotes(two, 'P1', '2');
  const twoCounts = `${p1.voices.length} ${v1.notes.length}/${v2.notes.length} ${v1.notes.filter((n) => n.lyric).length}/${v2.notes.filter((n) => n.lyric).length} ${t1.length}/${t2.length}`;
  R('two voices: voices, notes, lyrics, timed', twoCounts, '', '2 12/8 9/8 12/8', twoCounts === '2 12/8 9/8 12/8' && v1.name === 'Sopran i Alt 1' && v2.staff === 1);
  const pickupOk = two.measures.length === 4 && two.measures[0].label === '0' && two.measures[0].length === 1 && v1.notes[0].measureLabel === '0' && v1.notes[0].measure === 1;
  const pickBeat = m.beatOf(two, 0);
  R('pickup: measure "0", 1 quarter, first note on beat 4', `${two.measures[0].label} ${two.measures[0].length} ${pickBeat.beat}`, '', '0 1 4', pickupOk && pickBeat.beat === 4 && pickBeat.label === '0' && t1[0].beat === 4);
  R('repeats not expanded (measures / length)', `${two.measures.length}/${two.length}`, '', '4/13', two.measures.length === 4 && two.length === 13);
  R('metronome with dotted beat unit → quarters per minute', two.tempo.map((t) => `${t.at}:${t.bpm}`).join(' '), '', '0:90', two.tempo.length === 1 && two.tempo[0].bpm === 90);
  const chord = v1.notes[1];
  R('chord: top note first, the others in chord', `${chord.midi} [${chord.chord?.join(',')}]`, '', '78 [74]', chord.midi === 78 && chord.chord?.length === 1 && chord.chord[0] === 74);
  const grace = t1.find((n) => n.midi === 76);
  const cis = t1.find((n) => n.midi === 73);
  const graceOk = grace !== undefined && cis !== undefined && Math.abs(grace.start - m.secondsAt(two, 3)) < 1e-9 && Math.abs(grace.end - grace.start - 0.06) < 1e-9 && Math.abs(cis.start - grace.end) < 1e-9 && v1.notes[2].grace === true;
  R('grace: on the beat, 60 ms taken from the main note', grace === undefined ? 'missing' : (grace.end - grace.start) * 1000, 'ms', '60, main note after it', graceOk);
  const trip = t1.filter((n) => n.startQ >= 4 - 1e-9 && n.startQ < 5 - 1e-9).map((n) => n.startQ);
  const tripOk = trip.length === 3 && Math.abs(trip[1] - 13 / 3) < 1e-9 && Math.abs(trip[2] - 14 / 3) < 1e-9;
  R('triplets: starts 4, 4⅓, 4⅔ q', trip.map((x) => x.toFixed(4)).join(' '), 'q', '4 4.3333 4.6667', tripOk);
  const fwd = t2.find((n) => n.lyric === 'ka');
  R('<forward> in voice 2: next note at 4 q', fwd?.startQ ?? NaN, 'q', '4', fwd !== undefined && Math.abs(fwd.startQ - 4) < 1e-9);
  const kaI = t1.findIndex((n) => n.lyric === 'ka');
  const melTwo = kaI >= 0 && v1.notes.find((n) => n.lyric?.text === 'ka')?.lyric.extend === true && t1[kaI + 1].lyric === undefined && t1[kaI + 2].lyric === undefined;
  const twoDyn = two.dynamics.map((d) => `${d.value}@${d.at}`).join(' ');
  R('melisma over triplets; <sound dynamics> as the nearest mark', `${melTwo} ${twoDyn}`, '', 'true mf@0 p@5', melTwo && twoDyn === 'mf@0 p@5' && t1.find((n) => n.startQ >= 5)?.dynamic === 'p');

  /* -- .mxl and encodings --------------------------------------------------------------------------------------------------- */
  const fromMxl = await m.readScoreFile(mxlBytes, 'cantorium-quartet.mxl');
  R('.mxl: same score as the .musicxml', JSON.stringify(fromMxl) === JSON.stringify(q), '', 'true', JSON.stringify(fromMxl) === JSON.stringify(q));
  const saved = globalThis.DecompressionStream;
  let viaZlib;
  try { globalThis.DecompressionStream = undefined; viaZlib = await m.readScoreFile(mxlBytes, 'renamed.bin'); } finally { globalThis.DecompressionStream = saved; }
  R('.mxl without DecompressionStream (Node zlib), any name', JSON.stringify(viaZlib) === JSON.stringify(q), '', 'true', JSON.stringify(viaZlib) === JSON.stringify(q));
  const utf8 = new TextEncoder().encode(twoText);
  const le = new Uint8Array(2 + twoText.length * 2);
  const be = new Uint8Array(2 + twoText.length * 2);
  le[0] = 0xff; le[1] = 0xfe; be[0] = 0xfe; be[1] = 0xff;
  for (let i = 0; i < twoText.length; i++) {
    const c = twoText.charCodeAt(i);
    le[2 + 2 * i] = c & 0xff; le[3 + 2 * i] = c >> 8;
    be[2 + 2 * i] = c >> 8; be[3 + 2 * i] = c & 0xff;
  }
  const bom8 = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8]);
  const twoJson = JSON.stringify(two);
  const encOk = [await m.readScoreFile(utf8, 'a.musicxml'), await m.readScoreFile(bom8, 'a.xml'), await m.readScoreFile(le, 'a.musicxml'), await m.readScoreFile(be, 'a.xml')]
    .every((s) => JSON.stringify(s) === twoJson);
  R('encodings: UTF-8, UTF-8 BOM, UTF-16 LE/BE BOM', encOk, '', 'true', encOk);
  const badZip = await errorOfAsync(() => m.readScoreFile(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]), 'x.mxl'));
  R('broken .mxl → stable error code', badZip, '', 'score.notZip', badZip === 'score.notZip');

  /* -- robustness ------------------------------------------------------------------------------------------------------------- */
  const rob = m.parseMusicXml(ROBUST);
  const rv = rob.parts[1]?.voices[0]?.notes ?? [];
  const robOk = rob.title === 'R&B ąą "q"' && rob.parts[0].name === 'Percą' && rob.parts[1].name === 'Głos <1>' && rv.length === 2 && rv[0].midi === 70
    && rv[0].lyric?.text === 'R&B_za<ż>' && rv[0].lyric?.syllabic === 'single' && rv[1].lyric?.text === 'ą&own;' && rv[0].tieStart && rv[1].tieStop
    && rob.times[0].beats === 4 && m.timedNotes(rob, 'P1', '1').length === 1;
  R('robustness: entities, CDATA, comments, DOCTYPE subset, unknown elements, odd attributes, elision', robOk, '', 'true', robOk);
  const order = m.voicesOf(rob).map((v) => v.partId).join(',');
  R('voicesOf: pitched voices first, percussion last', order, '', 'P1,DR', order === 'P1,DR');
  const tw = m.parseMusicXml(TIMEWISE);
  const twOk = JSON.stringify(tw) === JSON.stringify(m.parseMusicXml(PARTWISE_OF_TIMEWISE));
  R('timewise: read as the same partwise score', twOk, '', 'true', twOk);
  const errs = `${errorOf(() => m.parseMusicXml('<opus/>'))} ${errorOf(() => m.parseMusicXml('<score-partwise><part id="P1"'))} ${errorOf(() => m.parseMusicXml('no xml'))}`;
  R('errors: stable codes', errs, '', 'score.notMusicXml score.badXml score.badXml', errs === 'score.notMusicXml score.badXml score.badXml');

  /* -- speed -------------------------------------------------------------------------------------------------------------------- */
  const big = bigScore(200, 8);
  // Wall time on a shared machine: the gate is the best of 5 runs (the steady cost); the first run (with JIT warm-up) is written down.
  const runs = [];
  for (let r = 0; r < 5; r++) runs.push(await kit.timed(() => m.parseMusicXml(big)));
  const bigNotes = runs[0].value.parts.reduce((n, p) => n + p.voices[0].notes.length, 0);
  const bestParse = Math.min(...runs.map((r) => r.ms));
  R(`speed: parse 200 bars × 8 parts (${bigNotes} notes, ${(big.length / 1e6).toFixed(1)} MB), best of 5`, bestParse, 'ms', '< 300', bestParse < 300 && bigNotes === 12800);
  R('speed: the same, first run (JIT warm-up included)', runs[0].ms, 'ms', 'info', null);
  const bigScoreParsed = runs[0].value;
  const tq = await kit.timed(() => m.voicesOf(bigScoreParsed).map((v) => m.timedNotes(bigScoreParsed, v.partId, v.voice).length));
  R('speed: timedNotes of all 8 voices', tq.ms, 'ms', 'info', null);

  /* -- guide synth -------------------------------------------------------------------------------------------------------------- */
  const sr = 48000;
  let worstCents = 0;
  for (const a4 of [440, 442]) {
    for (const midi of [45, 57, 62, 69, 76.5, 81]) {
      const note = { id: 'x', index: 0, start: 0.1, end: 2.1, startQ: 0, endQ: 4, midi, measure: 1, beat: 1 };
      for (const timbre of ['soft', 'bright', 'hum']) {
        const audio = m.renderGuide([note], sr, { a4, timbre });
        const f = acfPitch(audio, sr, 1.0, 1.25);
        const want = a4 * 2 ** ((midi - 69) / 12);
        worstCents = Math.max(worstCents, Math.abs(1200 * Math.log2(f / want)));
      }
    }
  }
  R('guide: held-note pitch by autocorrelation, A4 = 440 and 442 (max error)', worstCents, 'ct', '≤ 2', worstCents <= 2);
  let refCents = 0;
  let refPeak = 0;
  for (const a4 of [440, 442]) {
    const tone = m.referenceTone(64, sr, 2, a4);
    refCents = Math.max(refCents, Math.abs(1200 * Math.log2(acfPitch(tone, sr, 1.0, 1.25) / (a4 * 2 ** (-5 / 12)))));
    for (const v of tone) refPeak = Math.max(refPeak, Math.abs(v));
  }
  R('reference tone: pitch (max error) / peak', `${refCents.toFixed(3)} / ${(20 * Math.log10(refPeak)).toFixed(2)}`, 'ct / dBFS', '≤ 2 / ≤ −12', refCents <= 2 && 20 * Math.log10(refPeak) <= -11.99);
  const long = [];
  for (let i = 0; i < 360; i++) long.push({ id: `n${i}`, index: i, start: i * 0.5, end: i * 0.5 + 0.48, startQ: i, endQ: i + 1, midi: 55 + (i % 12), measure: 1 + (i >> 2), beat: 1 + (i % 4), dynamic: i % 3 === 0 ? 'p' : 'mf' });
  const guideRuns = [];
  for (let r = 0; r < 3; r++) guideRuns.push(await kit.timed(() => m.renderGuide(long, sr, { timbre: 'bright' })));
  const bestGuide = Math.min(...guideRuns.map((r) => r.ms));
  R('guide: 3 minutes at 48 kHz (bright, 360 notes), best of 3', bestGuide, 'ms', '< 300', bestGuide < 300 && guideRuns[0].value.length >= 180 * sr);
  R('guide: the same, first run', guideRuns[0].ms, 'ms', 'info', null);
  const sopGuide = await kit.timed(() => m.renderGuide(tS, sr));
  const vpGuide = m.renderGuide(tV, sr);
  let vpPeak = 0;
  for (const v of vpGuide) vpPeak = Math.max(vpPeak, Math.abs(v));
  const finiteOk = sopGuide.value.every(Number.isFinite) && vpGuide.every(Number.isFinite) && vpPeak > 0.01;
  R('guide: soprano of the quartet and the VP hits render (finite, audible)', `${sopGuide.ms.toFixed(1)} ms, VP peak ${vpPeak.toFixed(3)}`, '', 'finite, VP > 0.01', finiteOk);

  /* -- click ------------------------------------------------------------------------------------------------------------------- */
  const end = m.secondsAt(q, 56);
  let clickWorst = 0;
  let clickCountOk = true;
  let accentOk = true;
  for (const sound of ['wood', 'beep', 'soft']) {
    const click = m.renderClick(q, sr, 0, end, { sound, levelDb: -18 });
    const beats = m.beatGrid(q, 0, 56);
    const found = onsets(click, 1e-4);
    if (found.length !== beats.length || beats.length !== 56) { clickCountOk = false; continue; }
    const amp = found.map((i) => Math.abs(click[i]));
    const loudest = Math.max(...amp);
    beats.forEach((b, i) => {
      clickWorst = Math.max(clickWorst, Math.abs(found[i] - m.secondsAt(q, b.q) * sr));
      if (b.accent !== amp[i] > 0.8 * loudest) accentOk = false;
    });
  }
  R('click: onsets on the beat times (56 beats, 3 sounds, max error)', clickCountOk ? clickWorst : 'count wrong', 'samples', '≤ 1, accents on bar starts', clickCountOk && accentOk && clickWorst <= 1);
  const from = m.secondsAt(q, 32);
  const ci = m.countIn(q, from, 2);
  const withCount = m.renderClick(q, sr, from, m.secondsAt(q, 38), { countInBars: 2 });
  const cOn = onsets(withCount, 1e-4);
  const beat = 60 / 76;
  const wantOn = [...ci.beats.map((b) => from + b.t), ...m.beatGrid(q, 32, 38).map((b) => m.secondsAt(q, b.q))].map((t) => (t - (from - ci.seconds)) * sr);
  const ciWorst = cOn.length === wantOn.length ? Math.max(...wantOn.map((w, i) => Math.abs(cOn[i] - w))) : Infinity;
  R('click: count-in 2 bars of 3/4 at ♩=76 before m. 9 (length, onsets)', `${ci.seconds.toFixed(6)} s, ${ciWorst} samples`, '', `${(6 * beat).toFixed(6)} s, ≤ 1`,
    Math.abs(ci.seconds - 6 * beat) < 1e-9 && ci.beats.filter((b) => b.accent).length === 2 && ciWorst <= 1);

  /* -- MIDI ---------------------------------------------------------------------------------------------------------------------- */
  const centsOf = (i) => [0, 12.5, -37, 0.4, 88, -150, 3][i % 7];
  const sung = tS.map((n, i) => ({ start: n.start + 0.0123 * (i % 3), end: n.end - 0.01, midi: n.midi, cents: centsOf(i), velocity: 60 + (i % 5) * 10 }));
  const hits = tV.map((n) => ({ start: n.start, end: n.start + 0.1, midi: n.midi === 65 ? 36 : n.midi === 72 ? 38 : 42 }));
  const frac = [{ start: 0.5, end: 1.5, midi: 60.25 }, { start: 2, end: 3.333, midi: 61 }];
  const check = (bytes, tracks) => {
    const read = readMidi(bytes);
    let timeErr = 0;
    let bendErr = 0;
    let ok = read.format === 1 && read.tracks.length === tracks.length + 1;
    tracks.forEach((t, k) => {
      const got = read.tracks[k + 1];
      if (got.name !== t.name || got.notes.length !== t.notes.length) { ok = false; return; }
      const want = [...t.notes].sort((a, b) => a.start - b.start);
      const have = [...got.notes].sort((a, b) => a.start - b.start);
      want.forEach((w, i) => {
        const h = have[i];
        const key = Math.round(w.midi);
        const cents = t.percussion ? 0 : (w.cents ?? 0) + (w.midi - key) * 100;
        const pitch = Math.abs(cents) < 1 ? key : key + cents / 100;
        const heard = h.key + (h.bend - 8192) / 8192 * 2;
        timeErr = Math.max(timeErr, Math.abs(h.start - w.start), Math.abs(h.end - w.end));
        if (t.percussion) { if (h.ch !== 9 || h.bend !== 8192 || h.key !== key) ok = false; }
        else {
          bendErr = Math.max(bendErr, Math.abs(heard - pitch) * 100);
          if (h.key !== key || (Math.abs(cents) < 1 && h.bend !== 8192)) ok = false;
          if (bendRange(got.cc.get(h.ch)) !== 2) ok = false;
        }
        if (w.velocity !== undefined && h.vel !== w.velocity) ok = false;
      });
    });
    return { ok, timeErr, bendErr };
  };
  const tracks = [{ name: 'Sopran', notes: sung }, { name: 'VP', notes: hits, percussion: true }, { name: 'Ułamki', notes: frac }];
  const withMap = check(m.encodeMidi(tracks, q.tempo), tracks);
  const plain = check(m.encodeMidi(tracks, null), tracks);
  R('MIDI with the tempo map: read back (times max error)', withMap.timeErr * 1000, 'ms', '≤ 1, notes/keys/channels/RPN', withMap.ok && withMap.timeErr <= 0.001);
  R('MIDI at 120 bpm (no map): read back (times max error)', plain.timeErr * 1000, 'ms', '≤ 1', plain.ok && plain.timeErr <= 0.001);
  R('MIDI: pitch bends (max error against midi + cents)', Math.max(withMap.bendErr, plain.bendErr), 'ct', '≤ 0.05', Math.max(withMap.bendErr, plain.bendErr) <= 0.05);
  const beatTick = readMidi(m.encodeMidi([{ name: 'x', notes: [{ start: m.secondsAt(q, 33), end: m.secondsAt(q, 34), midi: 60 }] }], q.tempo));
  const t0 = beatTick.tracks[1].notes[0];
  R('MIDI: ticks follow the score (m. 9 beat 2 at 33 q)', Math.abs(t0.start - m.secondsAt(q, 33)) * 1000, 'ms', '≤ 1', Math.abs(t0.start - m.secondsAt(q, 33)) < 0.001);
  return rows;
}
