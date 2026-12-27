// Loads the app's TypeScript (rig, costume specs, the Skia renderer) into plain Node: .ts/.tsx files
// are transpiled on require with the TypeScript compiler already in node_modules, `@/` imports map
// to src/, and the React Native modules the renderer imports are stubbed. `@shopify/react-native-skia`
// is backed by either a recording fake (fast, for the audit) or CanvasKit (real drawing, for PNGs).

/* global __dirname */
const fs = require('fs');
const path = require('path');
const Module = require('module');

const ROOT = path.resolve(__dirname, '..', '..');
const ts = require(path.join(ROOT, 'node_modules', 'typescript'));
const SKIA_TYPES = path.join(ROOT, 'node_modules/@shopify/react-native-skia/lib/commonjs/skia/types');

const stubs = {
  'react-native-reanimated': {
    useDerivedValue: (f) => ({ value: undefined, f }),
    useSharedValue: (v) => ({ value: v }),
    useAnimatedReaction: () => {},
    useFrameCallback: () => ({ setActive() {} }),
    useReducedMotion: () => false,
  },
  'expo-router': { useFocusEffect: () => {} },
  'expo-sqlite/localStorage/install': {},
};
let skiaStub = null;

/** Functions a file keeps to itself that the checks need, exported after transpiling. */
const EXTRA_EXPORTS = {
  'character-canvas': ['makeKit', 'drawScene'],
};

function compile(module, filename) {
  const src = fs.readFileSync(filename, 'utf8');
  let out = ts.transpileModule(src, {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const base = path.basename(filename).replace(/\.(orig\.)?tsx?$/, '');
  for (const name of EXTRA_EXPORTS[base] || []) out += `\nexports.__${name} = ${name};`;
  module._compile(out, filename);
}
require.extensions['.ts'] = compile;
require.extensions['.tsx'] = compile;

const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, ...rest) {
  if (request in stubs || request === '@shopify/react-native-skia') return request;
  if (request.startsWith('@/')) {
    const base = path.join(ROOT, 'src', request.slice(2));
    for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
      if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return base + ext;
    }
  }
  try {
    return resolve.call(this, request, parent, ...rest);
  } catch (e) {
    // Files outside the project (a baseline copy) still use the project's packages.
    if (!request.startsWith('.')) return require.resolve(request, { paths: [ROOT] });
    throw e;
  }
};
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request in stubs) return stubs[request];
  if (request === '@shopify/react-native-skia') {
    if (!skiaStub) throw new Error('Pick a Skia backend first (pickFakeSkia / pickCanvasKit)');
    return skiaStub;
  }
  return load.call(this, request, ...rest);
};

function enums() {
  return {
    PaintStyle: require(path.join(SKIA_TYPES, 'Paint/Paint.js')).PaintStyle,
    StrokeCap: require(path.join(SKIA_TYPES, 'Paint/Paint.js')).StrokeCap,
    StrokeJoin: require(path.join(SKIA_TYPES, 'Paint/Paint.js')).StrokeJoin,
    ClipOp: require(path.join(SKIA_TYPES, 'Canvas.js')).ClipOp,
    PathOp: require(path.join(SKIA_TYPES, 'Path/Path.js')).PathOp,
    Canvas: () => null,
    Picture: () => null,
  };
}

const BAD = /NaN|undefined|Infinity|null/;

/** A Skia stand-in that only records: paths keep their SVG, paints their colour, alpha and width. */
function fakeSkia() {
  const problems = [];
  const checkNum = (what, ...v) => {
    for (const x of v) if (typeof x !== 'number' || !Number.isFinite(x)) problems.push(`${what}: ${x}`);
  };
  const makePath = (d) => {
    const p = {
      __d: d,
      moveTo(x, y) {
        checkNum('moveTo', x, y);
        p.__d += `M${x} ${y}`;
        return p;
      },
      lineTo(x, y) {
        checkNum('lineTo', x, y);
        p.__d += `L${x} ${y}`;
        return p;
      },
      quadTo(a, b, x, y) {
        checkNum('quadTo', a, b, x, y);
        p.__d += `Q${a} ${b} ${x} ${y}`;
        return p;
      },
      close() {
        p.__d += 'Z';
        return p;
      },
      addArc(r, a, s) {
        checkNum('addArc', r.x, r.y, r.width, r.height, a, s);
        p.__d += 'arc';
        return p;
      },
    };
    return p;
  };
  const Skia = {
    Color: (c) => String(c).toUpperCase(),
    Paint: () => {
      const p = {
        color: '#000000',
        alpha: 1,
        stroke: 0,
        cap: 1,
        style: 0,
        setAntiAlias() {},
        setColor(c) {
          p.color = c;
        },
        setAlphaf(a) {
          checkNum('alpha', a);
          p.alpha = a;
        },
        getAlphaf() {
          return p.alpha;
        },
        setStyle(s) {
          p.style = s;
        },
        setStrokeWidth(w) {
          p.stroke = w;
        },
        setStrokeCap(c) {
          p.cap = c;
        },
        setStrokeJoin() {},
      };
      return p;
    },
    Path: {
      MakeFromSVGString: (d) => {
        if (typeof d !== 'string' || BAD.test(d)) problems.push(`path: ${String(d).slice(0, 80)}`);
        return makePath(String(d));
      },
      Make: () => makePath(''),
      MakeFromOp: (a) => makePath(`op(${a.__d})`),
    },
    XYWHRect: (x, y, width, height) => {
      checkNum('rect', x, y, width, height);
      return { x, y, width, height };
    },
    RRectXY: (rect, rx, ry) => {
      checkNum('rrect', rx, ry);
      return { rect, rx, ry };
    },
    PictureRecorder: () => {
      throw new Error('not in the audit');
    },
  };
  return { Skia, problems, checkNum };
}

/** A canvas that records every call: what was drawn, with which paint, and the current transform. */
function recordingCanvas(checkNum) {
  const calls = [];
  let depth = 0;
  const rec = (op, args, paint, shape) => {
    for (const a of args) if (typeof a === 'number') checkNum(op, a);
    calls.push({ op, args, paint, shape, depth });
  };
  return {
    calls,
    get depth() {
      return depth;
    },
    save() {
      depth++;
      rec('save', []);
    },
    saveLayer() {
      depth++;
      rec('save', []);
    },
    restore() {
      depth--;
      rec('restore', []);
    },
    translate(x, y) {
      rec('translate', [x, y]);
    },
    rotate(d, x, y) {
      rec('rotate', [d, x, y]);
    },
    scale(x, y) {
      rec('scale', [x, y]);
    },
    clipRect(r) {
      rec('clipRect', [r.x, r.y, r.width, r.height]);
    },
    clipPath(p) {
      rec('clipPath', [], null, p.__d);
    },
    drawPath(p, paint) {
      rec('drawPath', [], paint, p.__d);
    },
    drawCircle(x, y, r, paint) {
      rec('drawCircle', [x, y, r], paint);
    },
    drawOval(r, paint) {
      rec('drawOval', [r.x, r.y, r.width, r.height], paint);
    },
    drawLine(a, b, c, d, paint) {
      rec('drawLine', [a, b, c, d], paint);
    },
    drawRRect(r, paint) {
      rec('drawRRect', [r.rect.x, r.rect.y, r.rect.width, r.rect.height, r.rx, r.ry], paint);
    },
  };
}

function pickFakeSkia() {
  const fake = fakeSkia();
  skiaStub = { ...enums(), Skia: fake.Skia };
  return fake;
}

async function pickCanvasKit() {
  const CanvasKitInit = require(path.join(ROOT, 'node_modules/canvaskit-wasm/bin/canvaskit.js'));
  const CK = await CanvasKitInit({ locateFile: (f) => path.join(ROOT, 'node_modules/canvaskit-wasm/bin', f) });
  const { JsiSkApi } = require(path.join(ROOT, 'node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'));
  const Skia = JsiSkApi(CK);
  skiaStub = { ...enums(), Skia };
  return { CK, Skia };
}

/** Loads a file of the app (path relative to src/, or absolute). */
function app(file) {
  return require(path.isAbsolute(file) ? file : path.join(ROOT, 'src', file));
}

module.exports = { ROOT, app, pickFakeSkia, pickCanvasKit, recordingCanvas };
