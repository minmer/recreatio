/**
 * 2026-12-25 — THE CANTORIUM'S MODEL REGISTRY (documentation/CANTORIUM.md "Models and licences"): every machine-learning model the
 * Cantorium can use — what it does, who made it, its licence (code and weights differ; the weights' licence is the one written
 * here), whether it is non-commercial, where it comes from, its files with byte sizes and SHA-256, its input format, what is used
 * when it is off or missing — plus the size budget per tier and the list of third-party CODE in the Cantorium's bundles and the
 * published algorithms we implemented ourselves (the "O programie / licencje" panel reads both). Pure data; `scripts/cantorium-
 * models.mjs` downloads from it and `scripts/cantorium/models.mjs` checks every file and licence against it.
 *
 * The base Cantorium needs no model at all: pYIN, tiers A/B, spectral gating and the vowel/consonant classifier are its own code.
 */

export type ModelTask = 'f0' | 'vocoder' | 'denoise' | 'align';
export type ModelId = 'swiftf0' | 'crepe-tiny' | 'fcpe' | 'rmvpe' | 'pc-nsf-hifigan' | 'deepfilternet3' | 'mms-fa' | 'bigvgan-v2' | 'pc-ddsp';
/** What runs instead when a model is off, not allowed or not installed (the Cantorium's own code, or another model). */
export type Fallback = 'pyin' | 'tier-b' | 'spectral-gating' | 'classifier' | ModelId;

/** Where a file is published: the file itself, or one entry of a published archive (unpacked by the script or "install from file"). */
interface FileSource {
  readonly url: string;
  readonly archive?: { readonly kind: 'zip' | 'tar.gz'; readonly entry: string; readonly bytes: number; readonly sha256: string };
}

interface ModelFile {
  /** Path under `cantorium/models/` (the app's own origin). */
  readonly name: string;
  readonly bytes: number;
  /** Lower-case hex. */
  readonly sha256: string;
  readonly from: FileSource;
}

/** The input format, exactly as the model was trained (technical, not translated). */
interface ModelIo {
  readonly sampleRate: number;
  /** Frame step of the model's output, seconds. */
  readonly hop: number;
  readonly inputs: readonly string[];
  readonly outputs: readonly string[];
  /** Front end details (STFT, mel, normalisation) and where they live. */
  readonly frontEnd: string;
}

export interface ModelEntry {
  readonly id: ModelId;
  readonly task: ModelTask;
  /**
   * Key prefix of its texts in `cantoriumModels.json`: `<text>.about` (what it does), `<text>.attribution` (the credit line the
   * licence asks for) and, when not available, `<text>.reason` (why it is not shipped).
   */
  readonly text: string;
  /** Proper name (not translated). */
  readonly name: string;
  readonly version: string;
  /** The weights' licence, SPDX id. */
  readonly licence: string;
  /** The licence of the published code the weights come with, SPDX id (may differ from the weights). */
  readonly codeLicence: string;
  readonly nonCommercial: boolean;
  /** Who made it (names, not translated). */
  readonly by: string;
  /** The project's own page. */
  readonly homepage: string;
  /** The licence text the attribution points to. */
  readonly licenceUrl: string;
  readonly files: readonly ModelFile[];
  readonly io: ModelIo | null;
  readonly fallback: Fallback;
  /** Where it runs best. */
  readonly backend: 'wasm' | 'webgpu';
  /** f0 trackers: live (small, streaming), offline (accurate), robust (opt-in, heavy). */
  readonly role?: 'live' | 'offline' | 'robust';
  /** In the default download (`scripts/cantorium-models.mjs`) or only with `--all`. */
  readonly set: 'default' | 'all';
  /** `false`: registered so the panel can say why it is not shipped (`<text>.reason`). */
  readonly available: boolean;
}

const HF = 'https://huggingface.co';

/** The files of the official DeepFilterNet3 ONNX archive (v0.5.6, `models/DeepFilterNet3_onnx.tar.gz`). */
const DFN_FILES: Readonly<Record<'enc.onnx' | 'erb_dec.onnx' | 'df_dec.onnx' | 'config.ini', { readonly bytes: number; readonly sha256: string }>> = {
  'enc.onnx': { bytes: 1954042, sha256: '7c5399d3da8a50ebef1c1a0ae421b33376aa5e45d0e92df16da7e83c9c131916' },
  'erb_dec.onnx': { bytes: 3292397, sha256: 'ab669a1d10afe20911728b33053a452071042317a90581092b325da7b2f9d895' },
  'df_dec.onnx': { bytes: 3340803, sha256: '23114ce3b0f6464b763ee62f7bb8aab6b2a129a21eabd5bcfe59413db05f278a' },
  'config.ini': { bytes: 2067, sha256: '415eb925d44990d938fb739f514aa3662c1ec0ea836cff044fa1291b82cb4290' }
};

/** The models (texts under `text`). */
export const MODELS: readonly ModelEntry[] = [
  {
    id: 'swiftf0', task: 'f0', text: 'cantoriumModels.models.swiftf0', name: 'SwiftF0', version: '0.3.0', licence: 'MIT', codeLicence: 'MIT', nonCommercial: false,
    by: 'Lars Nieradzik', homepage: 'https://github.com/lars76/swift-f0', licenceUrl: 'https://github.com/lars76/swift-f0/blob/v0.3.0/LICENSE',
    files: [{
      name: 'swiftf0/model.onnx', bytes: 135090, sha256: '6385e8c2ebc3872e82c9ff5946228de44cd3be77a750ea53698b7dbfe94b0a22',
      from: { url: 'https://raw.githubusercontent.com/lars76/swift-f0/v0.3.0/swift_f0/model.onnx' }
    }],
    io: {
      sampleRate: 16000, hop: 0.016, inputs: ['audio float32 [1, samples]', 'fmin float32 []', 'fmax float32 []'],
      outputs: ['pitch float64 [1, samples / 256] Hz', 'confidence float32 [1, samples / 256] (voiced ≥ 0.5)'],
      frontEnd: 'STFT inside the graph; frame k centred at sample 256·k; 46.875–2093.75 Hz; 30 s windows with 11 frames before and 10 after'
    },
    fallback: 'pyin', backend: 'wasm', role: 'live', set: 'default', available: true
  },
  {
    id: 'crepe-tiny', task: 'f0', text: 'cantoriumModels.models.crepeTiny', name: 'CREPE tiny', version: 'tiny (torchcrepe weights), ONNX rev 020de75', licence: 'MIT', codeLicence: 'MIT', nonCommercial: false,
    by: 'Jong Wook Kim, Justin Salamon, Peter Li, Juan Pablo Bello; torchcrepe by Max Morrison; ONNX export by Scicom',
    homepage: 'https://github.com/marl/crepe', licenceUrl: 'https://github.com/maxrmorrison/torchcrepe/blob/master/LICENSE',
    files: [{
      name: 'crepe/crepe-tiny.onnx', bytes: 1967100, sha256: '135d1eed1756c02290ba6f9c084c7b78bf9386f0739ae9f9bd900ea39856e96a',
      from: { url: `${HF}/Scicom-intl/crepe-onnx/resolve/020de751d0a5cb1cb6eedf5a9d31ffb285fdb7d6/crepe-tiny.onnx` }
    }],
    io: {
      sampleRate: 16000, hop: 0.01, inputs: ['frames float32 [T, 1024] (audio zero-padded 512 each side, hop 160)'],
      outputs: ['salience float32 [T, 360], bins of 20 ct from 1997.38 ct re 10 Hz'],
      frontEnd: 'per-frame mean/std normalisation inside the graph; frame i centred at i·10 ms'
    },
    fallback: 'pyin', backend: 'wasm', role: 'offline', set: 'all', available: true
  },
  {
    id: 'fcpe', task: 'f0', text: 'cantoriumModels.models.fcpe', name: 'FCPE', version: 'torchfcpe 0.0.4 (fcpe_c_v001)', licence: 'MIT', codeLicence: 'MIT', nonCommercial: false,
    by: 'CN_ChiTu; ONNX export by Scicom', homepage: 'https://github.com/CNChTu/FCPE', licenceUrl: 'https://github.com/CNChTu/FCPE/blob/main/LICENSE',
    files: [{
      name: 'fcpe/fcpe.onnx', bytes: 47798721, sha256: '1a36aeb24b8695dce42fb18c432deb2ca9cd46567afb1a12e0e16301d524b925',
      from: { url: `${HF}/Scicom-intl/fcpe-onnx/resolve/11b6e6f968224227acd682cee8397ebe5b1821e5/fcpe.onnx` }
    }],
    io: {
      sampleRate: 16000, hop: 0.01, inputs: ['audio float32 [1, samples]'],
      outputs: ['salience float32 [1, samples / 160 + 1, 360], bins evenly spaced in cents 32.7–1975.5 Hz'],
      frontEnd: 'mel inside the graph (432-sample reflect pad, uncentred STFT 1024/160, 128 Slaney mels 0–8000 Hz); frame i centred at i·10 ms + 5 ms'
    },
    fallback: 'pyin', backend: 'wasm', role: 'offline', set: 'default', available: true
  },
  {
    id: 'rmvpe', task: 'f0', text: 'cantoriumModels.models.rmvpe', name: 'RMVPE', version: 'RVC rmvpe.pt, ONNX rev df25b8a', licence: 'MIT', codeLicence: 'Apache-2.0', nonCommercial: false,
    by: 'Haojie Wei, Xueke Cao, Tangpeng Dan, Yueguo Chen; weights by the RVC project; ONNX export by Scicom',
    homepage: 'https://github.com/Dream-High/RMVPE', licenceUrl: 'https://huggingface.co/lj1995/VoiceConversionWebUI',
    files: [{
      name: 'rmvpe/rmvpe.onnx', bytes: 185845903, sha256: '648e1a7bf3795f39498841d35c2a100ab4997c045e7d5ed555b02aef0f3dfa32',
      from: { url: `${HF}/Scicom-intl/rmvpe-onnx/resolve/df25b8a1296f183d0bd8ddabeb616f0dcbf26d54/rmvpe.onnx` }
    }],
    io: {
      sampleRate: 16000, hop: 0.01, inputs: ['audio float32 [1, samples]'],
      outputs: ['salience float32 [1, samples / 160 + 1, 360], bins of 20 ct from 1997.38 ct re 10 Hz'],
      frontEnd: 'mel inside the graph (centred reflect STFT 1024/160, 128 HTK mels 30–8000 Hz); frame i centred at i·10 ms'
    },
    fallback: 'fcpe', backend: 'webgpu', role: 'robust', set: 'all', available: true
  },
  {
    id: 'pc-nsf-hifigan', task: 'vocoder', text: 'cantoriumModels.models.pcNsfHifigan', name: 'PC-NSF-HiFiGAN', version: '44.1k-hop512-128bin-2025.02', licence: 'CC-BY-NC-SA-4.0',
    codeLicence: 'MIT', nonCommercial: true, by: 'OpenVPI (DiffSinger Community)', homepage: 'https://openvpi.github.io/vocoders/',
    licenceUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    files: [
      {
        name: 'pc-nsf-hifigan/pc_nsf_hifigan_44.1k_hop512_128bin_2025.02.onnx', bytes: 56616643,
        sha256: 'b297c0c790dbcfe6b2123d87cc20bf8718969f91ffa3170a198c8fb53686155d',
        from: {
          url: 'https://github.com/openvpi/vocoders/releases/download/pc-nsf-hifigan-44.1k-hop512-128bin-2025.02/pc_nsf_hifigan_44.1k_hop512_128bin_2025.02.oudep',
          archive: { kind: 'zip', entry: 'pc_nsf_hifigan_44.1k_hop512_128bin_2025.02.onnx', bytes: 52760610, sha256: 'ba7d43142d41f6900c8264b5662ca7125a50feb8760bb8b9615c61a8f5e6902e' }
        }
      },
      {
        name: 'pc-nsf-hifigan/NOTICE.txt', bytes: 4103, sha256: 'fcfca845812eb462e82f4c19985fce2abc772af979226b9297287c97e9a97f65',
        from: {
          url: 'https://github.com/openvpi/vocoders/releases/download/pc-nsf-hifigan-44.1k-hop512-128bin-2025.02/pc_nsf_hifigan_44.1k_hop512_128bin_2025.02.oudep',
          archive: { kind: 'zip', entry: 'NOTICE.txt', bytes: 52760610, sha256: 'ba7d43142d41f6900c8264b5662ca7125a50feb8760bb8b9615c61a8f5e6902e' }
        }
      }
    ],
    io: {
      sampleRate: 44100, hop: 512 / 44100, inputs: ['mel float32 [1, frames, 128] (ln of the magnitude mel, clamp 1e-5)', 'f0 float32 [1, frames] Hz'],
      outputs: ['waveform float32 [1, frames · 512]'],
      frontEnd: 'outside the graph: reflect pad 768 each side, uncentred STFT n_fft 2048 / win 2048 (periodic Hann) / hop 512, 128 Slaney mels 40–16000 Hz'
    },
    fallback: 'tier-b', backend: 'webgpu', set: 'all', available: true
  },
  {
    id: 'deepfilternet3', task: 'denoise', text: 'cantoriumModels.models.deepfilternet3', name: 'DeepFilterNet3', version: '0.5.6', licence: 'MIT OR Apache-2.0', codeLicence: 'MIT OR Apache-2.0',
    nonCommercial: false, by: 'Hendrik Schröter et al.', homepage: 'https://github.com/Rikorose/DeepFilterNet', // i18n-ignore
    licenceUrl: 'https://github.com/Rikorose/DeepFilterNet/blob/v0.5.6/LICENSE-MIT',
    files: (['enc.onnx', 'erb_dec.onnx', 'df_dec.onnx', 'config.ini'] as const).map((entry) => ({
      name: `deepfilternet3/${entry}`,
      ...DFN_FILES[entry],
      from: {
        url: 'https://github.com/Rikorose/DeepFilterNet/raw/v0.5.6/models/DeepFilterNet3_onnx.tar.gz',
        archive: { kind: 'tar.gz' as const, entry: `tmp/export/${entry}`, bytes: 7983136, sha256: 'c94d91f70911001c946e0fabb4aa9adc37045f45a03b56008cb0c8244cb63616' }
      }
    })),
    io: {
      sampleRate: 48000, hop: 0.01, inputs: ['feat_erb float32 [1, 1, T, 32]', 'feat_spec float32 [1, 2, T, 96]'],
      outputs: ['erb mask [1, 1, T, 32]', 'deep-filter coefficients [1, T, 96, 10] (order 5, re/im)'],
      frontEnd: 'outside the graph: Vorbis-window STFT 960/480, 32 ERB bands, exponential mean / unit norms (alpha 0.99), 2-frame look-ahead'
    },
    fallback: 'spectral-gating', backend: 'wasm', set: 'default', available: true
  },
  {
    id: 'mms-fa', task: 'align', text: 'cantoriumModels.models.mmsFa', name: 'MMS forced aligner (300M)', version: 'mms-300m-1130 / ONNX q4', licence: 'CC-BY-NC-4.0', codeLicence: 'MIT',
    nonCommercial: true, by: 'Meta AI (Massively Multilingual Speech); converted by Mahmoud Ashraf; ONNX by onnx-community',
    homepage: 'https://huggingface.co/MahmoudAshraf/mms-300m-1130-forced-aligner', licenceUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
    files: [{
      name: 'mms-fa/model_q4.onnx', bytes: 241459144, sha256: 'b6ebc85a3c80059474f14747b8e72f944b49238d32a1c413b9b958e618e204b2',
      from: { url: `${HF}/onnx-community/mms-300m-1130-forced-aligner-ONNX/resolve/2100fb247d8e43962eef24491597fbeb8b469531/onnx/model_q4.onnx` }
    }],
    io: {
      sampleRate: 16000, hop: 0.02, inputs: ['input_values float32 [1, samples] (zero mean, unit variance)'],
      outputs: ['logits float32 [1, frames, 31] (CTC: <blank> + romanised letters)'],
      frontEnd: 'raw waveform; conv feature encoder inside the graph (receptive field 400 samples, stride 320)'
    },
    fallback: 'classifier', backend: 'webgpu', set: 'all', available: true
  },
  {
    id: 'bigvgan-v2', task: 'vocoder', text: 'cantoriumModels.models.bigvganV2', name: 'BigVGAN v2', version: 'bigvgan_v2_44khz_128band_512x', licence: 'MIT', codeLicence: 'MIT', nonCommercial: false,
    by: 'NVIDIA (Sang-gil Lee, Wei Ping, Boris Ginsburg, Bryan Catanzaro, Sungroh Yoon)', homepage: 'https://github.com/NVIDIA/BigVGAN',
    licenceUrl: 'https://github.com/NVIDIA/BigVGAN/blob/main/LICENSE', files: [], io: null,
    fallback: 'tier-b', backend: 'webgpu', set: 'all', available: false
  },
  {
    id: 'pc-ddsp', task: 'vocoder', text: 'cantoriumModels.models.pcDdsp', name: 'pc-ddsp CombSub', version: '—', licence: 'MIT', codeLicence: 'MIT', nonCommercial: false,
    by: 'yxlllc', homepage: 'https://github.com/yxlllc/pc-ddsp', licenceUrl: 'https://github.com/yxlllc/pc-ddsp/blob/master/LICENSE', files: [], io: null,
    fallback: 'tier-b', backend: 'webgpu', set: 'all', available: false
  }
];

/* -- ONNX Runtime Web: the runtime files (copied from `node_modules/onnxruntime-web/dist/` by the script) ---------------------- */

export const ORT_VERSION = '1.31.1';
/** `wasm`: CPU only (every browser); `webgpu`: the native WebGPU execution provider plus the CPU one (Chrome, Edge). */
export type OrtBuild = 'wasm' | 'webgpu';

export interface RuntimeFile {
  /** Path under `cantorium/models/`. */
  readonly name: string;
  readonly bytes: number;
  readonly sha256: string;
}

/** One build: the main module, the Emscripten glue it imports, the WebAssembly binary. */
export const RUNTIME: Readonly<Record<OrtBuild, { readonly main: RuntimeFile; readonly glue: RuntimeFile; readonly wasm: RuntimeFile }>> = {
  wasm: {
    main: { name: 'ort/ort.wasm.min.mjs', bytes: 53725, sha256: 'c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234' },
    glue: { name: 'ort/ort-wasm-simd-threaded.mjs', bytes: 24738, sha256: '30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3' },
    wasm: { name: 'ort/ort-wasm-simd-threaded.wasm', bytes: 14848852, sha256: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d' }
  },
  webgpu: {
    main: { name: 'ort/ort.webgpu.min.mjs', bytes: 70742, sha256: '329cd956772397a1aedd668e911195d39afefb182f6fc14aafa4f08ac8d8f379' },
    glue: { name: 'ort/ort-wasm-simd-threaded.asyncify.mjs', bytes: 53457, sha256: '59cf781530e1a16df2a291d78798e3ec1152467edaec402d6f9599d85047c302' },
    wasm: { name: 'ort/ort-wasm-simd-threaded.asyncify.wasm', bytes: 28747738, sha256: 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec' }
  }
};

export const runtimeFiles = (build: OrtBuild): readonly RuntimeFile[] => [RUNTIME[build].main, RUNTIME[build].glue, RUNTIME[build].wasm];

/**
 * 2026-12-25 — The official npm package of onnxruntime-web: the six runtime files are `package/dist/<file>` inside it. "Install from
 * file" takes them out of it (each checked by its own SHA-256 above, so a package of the same files packed elsewhere works too).
 */
export const RUNTIME_PACKAGE = {
  name: `onnxruntime-web-${ORT_VERSION}.tgz`,
  url: `https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-${ORT_VERSION}.tgz`,
  bytes: 34586352,
  sha256: 'bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c'
} as const;

/* -- Every file of the registry, and the account copies ---------------------------------------------------------------------- */

/**
 * 2026-12-25 — The registry's version, stored with every copy in a studio (`store/model.ts` `ModelFileDoc.registry`). Raise it when a
 * file changes. A copy is found by its SHA-256 alone, so an old copy of an unchanged file keeps serving.
 */
export const REGISTRY_VERSION = '2026-12-25.2';

/** Whose file it is: a model, or ONNX Runtime (`runtime`, one of its two builds). */
export type FileOwner = ModelId | 'runtime';

export interface RegistryFile {
  readonly owner: FileOwner;
  /** For a runtime file: its build. */
  readonly build?: OrtBuild;
  readonly name: string;
  readonly bytes: number;
  readonly sha256: string;
}

/** Every file the registry knows, the models' (shipped ones only) and the runtime's of both builds. */
export const REGISTRY_FILES: readonly RegistryFile[] = [
  ...MODELS.filter((m) => m.available).flatMap((m) => m.files.map((f) => ({ owner: m.id, name: f.name, bytes: f.bytes, sha256: f.sha256 }))),
  ...(['wasm', 'webgpu'] as const).flatMap((build) => runtimeFiles(build).map((f) => ({ owner: 'runtime' as const, build, name: f.name, bytes: f.bytes, sha256: f.sha256 })))
];

/** The registry file of a SHA-256 (lower-case hex), or undefined. */
export const registryFileOf = (sha256: string): RegistryFile | undefined => REGISTRY_FILES.find((f) => f.sha256 === sha256);

/** The files of one owner (a runtime owner: of one build). */
export const filesOfOwner = (owner: FileOwner, build?: OrtBuild): readonly RegistryFile[] =>
  REGISTRY_FILES.filter((f) => f.owner === owner && (owner !== 'runtime' || build === undefined || f.build === build));

/**
 * 2026-12-25 — PHONES (documentation/CANTORIUM.md "Browsers and devices"): only the small models that run on the CPU are offered
 * there — the live pitch tracker and the like, never a WebGPU model (RMVPE, the vocoder, MMS) and never the WebGPU runtime build.
 */
export const PHONE_MODEL_MAX = 20_000_000;

/* -- Size budget per tier (order "Hard constraints", §5) --------------------------------------------------------------------- */

/**
 * What each tier may download the first time (runtime + weights), bytes. The base Cantorium downloads nothing extra; the checks
 * hold the registry's real sizes against these numbers.
 */
export const SIZE_BUDGET: readonly { readonly tier: string; readonly build: OrtBuild | null; readonly models: readonly ModelId[]; readonly budget: number }[] = [
  { tier: 'base', build: null, models: [], budget: 0 },
  { tier: 'f0-live', build: 'wasm', models: ['swiftf0'], budget: 16_000_000 },
  { tier: 'f0-offline', build: 'wasm', models: ['swiftf0', 'fcpe'], budget: 64_000_000 },
  { tier: 'f0-robust', build: 'webgpu', models: ['rmvpe'], budget: 220_000_000 },
  { tier: 'render-A', build: null, models: [], budget: 0 },
  { tier: 'render-B', build: null, models: [], budget: 0 },
  { tier: 'render-C', build: 'webgpu', models: ['pc-nsf-hifigan'], budget: 90_000_000 },
  { tier: 'denoise', build: 'wasm', models: ['deepfilternet3'], budget: 25_000_000 },
  { tier: 'align-A', build: 'webgpu', models: ['mms-fa'], budget: 280_000_000 }
];

/* -- Third-party code and published algorithms (the "O programie / licencje" panel) ------------------------------------------ */

interface CodeEntry {
  readonly id: string;
  /** Proper name (not translated). */
  readonly name: string;
  readonly version: string;
  /** SPDX id; `own` = written for the Cantorium after the published description in `ref`. */
  readonly licence: string;
  readonly kind: 'package' | 'algorithm';
  /** Authors / reference, as cited (not translated). */
  readonly ref: string;
  readonly url: string;
}

/** Everything the Cantorium's bundles contain from others (npm packages, also inside ORT's dist) and the algorithms it follows. */
export const CODE: readonly CodeEntry[] = [
  { id: 'onnxruntime-web', name: 'ONNX Runtime Web', version: ORT_VERSION, licence: 'MIT', kind: 'package', ref: 'Microsoft Corporation', url: 'https://github.com/microsoft/onnxruntime' },
  { id: 'onnxruntime-common', name: 'ONNX Runtime common', version: ORT_VERSION, licence: 'MIT', kind: 'package', ref: 'Microsoft Corporation', url: 'https://github.com/microsoft/onnxruntime' },
  { id: 'flatbuffers', name: 'FlatBuffers', version: '25.9.23', licence: 'Apache-2.0', kind: 'package', ref: 'Google LLC', url: 'https://github.com/google/flatbuffers' },
  { id: 'guid-typescript', name: 'guid-typescript', version: '1.0.9', licence: 'ISC', kind: 'package', ref: 'Nicolas Gaborit', url: 'https://github.com/NicolasDeveloper/guid-typescript' },
  { id: 'long', name: 'long.js', version: '5.3.2', licence: 'Apache-2.0', kind: 'package', ref: 'Daniel Wirtz, The Closure Library Authors', url: 'https://github.com/dcodeIO/long.js' },
  { id: 'platform', name: 'Platform.js', version: '1.3.6', licence: 'MIT', kind: 'package', ref: 'Benjamin Tan, John-David Dalton', url: 'https://github.com/bestiejs/platform.js' },
  { id: 'protobufjs', name: 'protobuf.js', version: '7.6.6', licence: 'BSD-3-Clause', kind: 'package', ref: 'Daniel Wirtz (with the @protobufjs/* helpers, BSD-3-Clause)', url: 'https://github.com/protobufjs/protobuf.js' },
  { id: 'react', name: 'React', version: '18.3.1', licence: 'MIT', kind: 'package', ref: 'Meta Platforms, Inc.', url: 'https://github.com/facebook/react' },
  { id: 'pyin', name: 'pYIN', version: '—', licence: 'own', kind: 'algorithm', ref: 'M. Mauch, S. Dixon: pYIN, ICASSP 2014; YIN: A. de Cheveigné, H. Kawahara 2002', url: 'https://doi.org/10.1109/ICASSP.2014.6853678' },
  { id: 'tony', name: 'Tony (note tracking)', version: '—', licence: 'own', kind: 'algorithm', ref: 'M. Mauch et al.: Computer-aided melody note transcription using the Tony software, 2015', url: 'https://code.soundsoftware.ac.uk/projects/tony' },
  { id: 'superflux', name: 'SuperFlux', version: '—', licence: 'own', kind: 'algorithm', ref: 'S. Böck, G. Widmer: Maximum filter vibrato suppression for onset detection, DAFx 2013', url: 'https://www.dafx.de/paper-archive/2013/papers/09.dafx2013_submission_12.pdf' },
  { id: 'world', name: 'WORLD vocoder (Harvest/DIO, CheapTrick, D4C)', version: '—', licence: 'own', kind: 'algorithm', ref: 'M. Morise, F. Yokomori, K. Ozawa: WORLD, IEICE 2016; reference code modified BSD (BSD-3-Clause), M. Morise', url: 'https://github.com/mmorise/World' },
  { id: 'psola', name: 'TD-PSOLA', version: '—', licence: 'own', kind: 'algorithm', ref: 'E. Moulines, F. Charpentier: Pitch-synchronous waveform processing techniques, Speech Communication 1990', url: 'https://doi.org/10.1016/0167-6393(90)90021-Z' },
  { id: 'bs1770', name: 'ITU-R BS.1770 / EBU R 128 loudness', version: 'BS.1770-5', licence: 'own', kind: 'algorithm', ref: 'ITU-R Recommendation BS.1770; EBU R 128', url: 'https://www.itu.int/rec/R-REC-BS.1770' },
  { id: 'krumhansl', name: 'Krumhansl–Kessler key profiles', version: '—', licence: 'own', kind: 'algorithm', ref: 'C. L. Krumhansl, E. J. Kessler 1982; C. L. Krumhansl: Cognitive Foundations of Musical Pitch, 1990', url: 'https://doi.org/10.1037/0033-295X.89.4.334' },
  { id: 'lpc', name: 'LPC formants', version: '—', licence: 'own', kind: 'algorithm', ref: 'J. D. Markel, A. H. Gray: Linear Prediction of Speech, 1976', url: 'https://doi.org/10.1007/978-3-642-66286-7' },
  { id: 'dtw', name: 'Dynamic time warping / HMM alignment', version: '—', licence: 'own', kind: 'algorithm', ref: 'H. Sakoe, S. Chiba 1978; L. R. Rabiner 1989', url: 'https://doi.org/10.1109/TASSP.1978.1163055' },
  { id: 'ctc', name: 'CTC forced alignment', version: '—', licence: 'own', kind: 'algorithm', ref: 'A. Graves et al.: Connectionist Temporal Classification, ICML 2006; L. Kürzinger et al. 2020', url: 'https://doi.org/10.1145/1143844.1143891' },
  { id: 'deepfilter', name: 'DeepFilterNet DSP (ERB features, deep filtering)', version: '0.5.6', licence: 'own', kind: 'algorithm', ref: 'H. Schröter et al.: DeepFilterNet, ICASSP 2022 / Interspeech 2023 (reference code MIT OR Apache-2.0)', url: 'https://arxiv.org/abs/2305.08227' },
  { id: 'mel', name: 'Slaney mel filter bank', version: '—', licence: 'own', kind: 'algorithm', ref: 'M. Slaney: Auditory Toolbox, 1998 (as in librosa, ISC)', url: 'https://engineering.purdue.edu/~malcolm/interval/1998-010/' },
  { id: 'kaiser', name: 'Windowed-sinc resampling (Kaiser)', version: '—', licence: 'own', kind: 'algorithm', ref: 'J. O. Smith: Digital Audio Resampling Home Page', url: 'https://ccrma.stanford.edu/~jos/resample/' },
  { id: 'mls', name: 'MLS / swept-sine latency measurement', version: '—', licence: 'own', kind: 'algorithm', ref: 'D. D. Rife, J. Vanderkooy 1989; A. Farina 2000', url: 'https://www.aes.org/e-lib/browse.cfm?elib=10211' },
  { id: 'flac', name: 'FLAC format', version: '1.4', licence: 'own', kind: 'algorithm', ref: 'Xiph.Org Foundation: FLAC format specification (RFC 9639)', url: 'https://www.rfc-editor.org/rfc/rfc9639' }
];

/** Licences counted as permissive for code (SPDX ids; `own` = our own implementation). */
export const PERMISSIVE = ['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC', 'Zlib', '0BSD', 'Unlicense', 'MIT OR Apache-2.0', 'own'] as const;

/* -- Lookups --------------------------------------------------------------------------------------------------------------- */

export function modelById(id: ModelId): ModelEntry {
  const found = MODELS.find((m) => m.id === id);
  if (found === undefined) throw new Error(`cantorium models: unknown model ${id}`);
  return found;
}

/** Bytes of a model's files. */
export const modelBytes = (m: ModelEntry): number => m.files.reduce((s, f) => s + f.bytes, 0);

/** Bytes the first use of `models` with `build` downloads (runtime + weights). */
export const downloadBytes = (build: OrtBuild | null, models: readonly ModelId[]): number =>
  (build === null ? 0 : runtimeFiles(build).reduce((s, f) => s + f.bytes, 0)) + models.reduce((s, id) => s + modelBytes(modelById(id)), 0);
