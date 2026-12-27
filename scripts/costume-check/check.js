// Automated check of the hero costumes on the character renderer. Runs in plain Node (the app's
// TypeScript is transpiled on load with the project's own TypeScript compiler):
//
//   node scripts/costume-check/check.js [--baseline <dir>] [--quick]
//
// 1. Dressing: every costume × hair × facial hair × glasses × top × fit × bottom × fit × expression ×
//    freckles goes through dressLook; the outfit must come out as the plain suit and the covered
//    parts must be taken off.
// 2. Render audit: drawScene (the real renderer) runs against a recording canvas for every distinct
//    dressed face × a few moves, and for a few looks × every move the rig can play at many moments.
//    No NaN/undefined in any path, transform or number; save/restore balanced; the look's own
//    outfit colours never drawn; skin, hair, eyes and glasses drawn only where the costume leaves
//    them showing, and never over the headgear; every costume shape drawn; regular-fit geometry.
// 3. Geometry (CanvasKit path ops on the fixed shapes): full helmets/masks cover the whole head;
//    open helmets/cowls cover all of it outside the face window; visors and goggles cover the eyes
//    in every expression; the circlet sits on the head above the eyes; held props stay off the face
//    in every move they're held in; capes and coat tails end above the ground.
// 4. With --baseline <dir> holding the renderer and rig as they were before costumes
//    (character-canvas.tsx, rig.ts): with no costume, every draw call matches the old renderer
//    exactly, and the rig's existing keys are unchanged.
// 5. Power moves: each costume's power is drawn for real through its loop with and without its
//    effects, and the eyes and mouth must stay in view (power-face.js).

const path = require('path');
const { app, pickFakeSkia, recordingCanvas, ROOT } = require('./load');
const { MOTIONS, SENTINEL, looksFor } = require('./looks');

const args = process.argv.slice(2);
const QUICK = args.includes('--quick');
const baselineDir = args.includes('--baseline') ? args[args.indexOf('--baseline') + 1] : null;

let failures = 0;
const failed = new Map();
function fail(kind, detail) {
  failures++;
  const list = failed.get(kind) ?? [];
  if (list.length < 5) list.push(detail);
  failed.set(kind, list);
}
const section = (name) => console.log(`\n== ${name}`);

async function main() {
  const fake = pickFakeSkia();
  const character = app('lib/character.ts');
  const { COSTUMES } = app('lib/costumes.ts');
  const specs = app('components/character/costumes/specs.ts');
  const { COSTUME_SPECS, dressLook, showsFace, layerShown, handFree, SLOTS } = specs;
  const { sceneFrame } = app('components/character/rig.ts');
  const canvasMod = app('components/character/character-canvas.tsx');
  const L = looksFor(character);

  // CanvasKit for geometry only (the renderer itself runs on the recording fake).
  const CanvasKitInit = require(path.join(ROOT, 'node_modules/canvaskit-wasm/bin/canvaskit.js'));
  const CK = await CanvasKitInit({ locateFile: (f) => path.join(ROOT, 'node_modules/canvaskit-wasm/bin', f) });

  // ---------- 1. Dressing ----------
  section('1. dressLook over every look');
  const base = { ...L.busy, ...SENTINEL, glassesColor: SENTINEL.glassesColor, pets: [] };
  const faces = new Map(COSTUMES.map((c) => [c, new Map()]));
  let combos = 0;
  for (const costume of COSTUMES) {
    const spec = COSTUME_SPECS[costume];
    if (spec.head !== 'shell' && spec.head !== 'open') fail('costume hides the face', `${costume} head=${spec.head}`);
    for (const hair of character.HAIR_STYLES)
      for (const facialHair of character.FACIAL_HAIR)
        for (const glasses of character.GLASSES)
          for (const top of character.TOPS)
            for (const topFit of character.FITS)
              for (const bottom of character.BOTTOMS)
                for (const bottomFit of character.FITS)
                  for (const expression of character.EXPRESSIONS)
                    for (const freckles of [false, true]) {
                      combos++;
                      const look = { ...base, hair, facialHair, glasses, top, topFit, bottom, bottomFit, expression, freckles };
                      const d = dressLook(look, costume);
                      const s = spec.suit;
                      if (
                        d.top !== 'longsleeve' ||
                        d.topFit !== 'regular' ||
                        d.bottom !== 'trousers' ||
                        d.bottomFit !== 'regular' ||
                        d.pattern !== 'none' ||
                        d.watch !== 'none' ||
                        d.topColor !== s.torso ||
                        d.sleeveColor !== s.sleeves ||
                        d.pantsColor !== s.legs ||
                        d.shoeColor !== s.shoes
                      )
                        fail('outfit not replaced', `${costume} ${top}/${topFit} ${bottom}/${bottomFit}`);
                      if (d.hair !== (spec.head === 'open' ? hair : 'bald')) fail('hair rule', `${costume} ${hair}`);
                      if (d.glasses !== (spec.glasses ? glasses : 'none')) fail('glasses rule', `${costume} ${glasses}`);
                      if (d.facialHair !== facialHair) fail('facial hair taken off', `${costume} ${facialHair}`);
                      if (d.freckles !== freckles) fail('freckles taken off', `${costume}`);
                      if (d.skin !== look.skin || d.expression !== expression) fail('face changed', costume);
                      const key = [d.hair, d.facialHair, d.glasses, d.expression, d.freckles].join('|');
                      if (!faces.get(costume).has(key)) faces.get(costume).set(key, d);
                    }
  }
  const distinct = [...faces.values()].reduce((a, m) => a + m.size, 0);
  console.log(`${combos.toLocaleString()} combinations dressed; ${distinct.toLocaleString()} distinct dressed faces`);

  // ---------- 2. Render audit ----------
  const layerKey = (l) => l.d + '|' + l.color.toUpperCase() + '|' + (l.stroke ?? 0) + '|' + (l.alpha ?? 1);
  const callKey = (c) => c.shape + '|' + c.paint.color + '|' + c.paint.stroke + '|' + c.paint.alpha;
  const STATIC_FACIAL = ['beard', 'goatee', 'moustache', 'chinTuft'];
  let frames = 0;
  const kits = new Map();
  let staticD = null;

  function audit(costume, dressed, motion, t, medal, seed = 0.37) {
    frames++;
    const where = `${costume ?? 'none'} ${motion} t=${t} hair=${dressed.hair} fh=${dressed.facialHair} gl=${dressed.glasses} ex=${dressed.expression}`;
    const entering = motion.startsWith('e-');
    const shown = entering ? { ...dressed, pets: [] } : dressed;
    const kk = JSON.stringify([shown, motion, medal, costume]);
    let kit = kits.get(kk);
    if (!kit) {
      kit = canvasMod.__makeKit(shown, motion, medal, costume);
      if (kits.size > 400) kits.clear();
      kits.set(kk, kit);
    }
    staticD ??= Object.fromEntries(Object.entries(kit.paths).map(([k, p]) => [k, p.__d]));
    const F = sceneFrame({ ...shown, idle: motion }, t, seed);
    for (const [k, v] of Object.entries(F)) {
      if (typeof v === 'number' ? !Number.isFinite(v) : /NaN|undefined|Infinity/.test(v))
        fail('bad frame value', `${where} ${k}=${v}`);
    }
    fake.problems.length = 0;
    const canvas = recordingCanvas(fake.checkNum);
    canvasMod.__drawScene(canvas, F, kit);
    if (fake.problems.length) fail('NaN in a draw call', `${where}: ${fake.problems[0]}`);
    let depth = 0;
    for (const c of canvas.calls) {
      if (c.op === 'save') depth++;
      if (c.op === 'restore') depth--;
      if (depth < 0) fail('restore without save', where);
    }
    if (depth !== 0) fail('save/restore unbalanced', where);
    if (!costume) return canvas.calls;

    const spec = COSTUME_SPECS[costume];
    const face = showsFace(costume);
    if (!face) fail('costume hides the face', where);
    const draws = canvas.calls.filter((c) => c.paint);
    // Outfit geometry is the regular cut, and nothing of the old outfit's shape is there.
    for (const k of ['torsoFlow', 'folds', 'baggyPants', 'baggyKnees', 'skirt', 'thighs', 'stripe', 'zip']) {
      if (F[k] !== 'M0 0') fail('outfit shape left', `${where} ${k}`);
    }
    if (
      kit.hoodie ||
      kit.tee ||
      kit.longHair !== (dressed.hair === 'long' || dressed.hair === 'longcurly' || dressed.hair === 'afro')
    ) {
      fail('kit flags', where);
    }
    const S = SENTINEL;
    const allowed = {
      [S.skin]: face ? [F.head, staticD.mouthPatch] : [],
      [S.hairColor]: [
        ...(spec.head === 'open' ? [F.hair, F.hairBack] : []),
        ...(dressed.facialHair !== 'none' ? [...STATIC_FACIAL.map((k) => staticD[k]), `op(${staticD.beard})`] : []),
      ],
      [S.eyeColor]: face ? [F.eyes] : [],
      [S.glassesColor]: dressed.glasses !== 'none' ? null : [],
      [S.topColor]: [],
      [S.sleeveColor]: [],
      [S.pantsColor]: [],
      [S.shoeColor]: [],
      [S.watchColor]: [],
    };
    for (const c of draws) {
      const ok = allowed[c.paint.color];
      if (ok && !ok.includes(c.shape))
        fail('own colour drawn where the costume covers it', `${where}: ${c.paint.color} ${c.op} ${String(c.shape).slice(0, 50)}`);
    }
    // The face is always there: skin and eyes drawn in every costume.
    if (!draws.some((c) => c.shape === F.head && c.paint.color === S.skin)) fail('face skin not drawn', where);
    if (!draws.some((c) => c.shape === F.eyes && c.paint.color === S.eyeColor)) fail('eyes not drawn', where);
    // Every costume shape for this move is drawn, and the headgear goes over the face and hair.
    const keys = new Set(draws.map(callKey));
    for (const slot of SLOTS) {
      for (const l of spec.layers[slot] ?? []) {
        if (!layerShown(l, motion) || (slot === 'cuff' && motion === 'p-crossed') || (l.cape && typeof F.cape === 'string')) continue;
        if (!keys.has(layerKey(l))) fail('costume shape not drawn', `${where} ${slot} ${l.d.slice(0, 30)}`);
      }
    }
    const headKeys = new Set((spec.layers.head ?? []).map(layerKey));
    const firstHead = draws.findIndex((c) => headKeys.has(callKey(c)));
    if (firstHead >= 0) {
      const after = draws.slice(firstHead);
      const under = [S.skin, S.hairColor, S.eyeColor, S.glassesColor, '#3B1F1F', '#FF6F91', '#A0522D'];
      const bad = after.find((c) => under.includes(c.paint.color));
      if (bad) fail('face, hair or glasses drawn over the headgear', `${where}: ${bad.paint.color} ${String(bad.shape).slice(0, 40)}`);
    }
    // Boots: one shaft per leg.
    if (
      spec.suit.boots &&
      canvas.calls.filter((c) => c.op === 'drawLine' && c.paint.color === spec.suit.boots.toUpperCase()).length !== 2
    ) {
      fail('boots', where);
    }
    return { F, kit };
  }

  section('2a. render audit: every distinct dressed face');
  for (const costume of COSTUMES) {
    let i = 0;
    for (const dressed of faces.get(costume).values()) {
      if (QUICK && i++ % 7) continue;
      for (const [motion, t] of [
        ['smile', 0.1],
        ['smile', 1.7],
        ['walk', 0.3],
        ['cheer', 0.2],
        ['sad', 0.5],
      ]) {
        audit(costume, { ...dressed, pets: ['bird'] }, motion, t, motion === 'cheer' ? 0 : undefined);
      }
    }
  }
  console.log(`${frames.toLocaleString()} frames audited`);

  section('2b. render audit: every move at many moments');
  const sweepLooks = [
    { ...base, pets: ['greycat', 'browndog', 'bird'] },
    {
      ...base,
      hair: 'long',
      facialHair: 'goatee',
      glasses: 'aviator',
      expression: 'angry',
      top: 'tank',
      topFit: 'regular',
      bottom: 'shorts',
      bottomFit: 'baggy',
      pets: ['horse', 'bunny'],
    },
    {
      ...base,
      hair: 'mohawk',
      facialHair: 'none',
      glasses: 'visor',
      expression: 'surprised',
      top: 'jacket',
      bottom: 'trousers',
      bottomFit: 'baggy',
      pets: [],
    },
    {
      ...base,
      hair: 'bald',
      facialHair: 'disconnected',
      glasses: 'monocle',
      expression: 'wink',
      top: 'jersey',
      topFit: 'baggy',
      bottom: 'skirt',
      pets: ['macaw'],
    },
  ];
  const times = QUICK ? [0, 0.7, 1.9] : Array.from({ length: 16 }, (_, i) => i * 0.29);
  const before = frames;
  const itemFails = new Set();
  for (const costume of COSTUMES) {
    const spec = COSTUME_SPECS[costume];
    for (const look of sweepLooks) {
      const dressed = dressLook(look, costume);
      for (const motion of MOTIONS) {
        for (const t of times) {
          const r = audit(costume, dressed, motion, t, t > 1 ? 1 : undefined, 0.11 + t);
          // Held props drawn in front of the head (moves with the arms in front) stay off the face;
          // with the arms behind, the head is drawn over them.
          for (const side of r.F.armsFront === 1 && r.kit.frontArms ? ['R', 'L'] : []) {
            const held = (spec.layers['hand' + side] ?? []).filter((l) => layerShown(l, motion));
            if (!held.length) continue;
            const { F } = r;
            const hx = F['hand' + side + 'X'];
            const hy = F['hand' + side + 'Y'];
            const a = (F['hand' + side + 'Deg'] * Math.PI) / 180;
            for (const l of held) {
              const b = boundsOf(CK, l.d);
              const mx = (b[0] + b[2]) / 2;
              const my = (b[1] + b[3]) / 2;
              for (const [x0, y0] of [
                [b[0], b[1]],
                [b[2], b[1]],
                [b[2], b[3]],
                [b[0], b[3]],
                [mx, my],
                [b[0], my],
                [b[2], my],
                [mx, b[1]],
                [mx, b[3]],
              ]) {
                let x = x0;
                let y = y0;
                if (l.at) {
                  const r2 = (l.at[2] * Math.PI) / 180;
                  [x, y] = [l.at[0] + x * Math.cos(r2) - y * Math.sin(r2), l.at[1] + x * Math.sin(r2) + y * Math.cos(r2)];
                }
                const wx = hx + x * Math.cos(a) - y * Math.sin(a);
                const wy = hy + x * Math.sin(a) + y * Math.cos(a);
                // Over the face: inside the head and below the brow, in the head's own frame.
                const ha = (-F.headDeg * Math.PI) / 180;
                const lx = (wx - F.headX) * Math.cos(ha) - (wy - F.headY) * Math.sin(ha);
                const ly = (wx - F.headX) * Math.sin(ha) + (wy - F.headY) * Math.cos(ha);
                if (Math.hypot(lx, ly) < 8.5 && ly > -3) {
                  const k = `${costume} ${motion} hand${side}`;
                  if (!itemFails.has(k)) fail('held prop over the face', `${k} t=${t.toFixed(2)}`);
                  itemFails.add(k);
                }
              }
            }
          }
        }
      }
    }
  }
  console.log(
    `${(frames - before).toLocaleString()} frames audited (${COSTUMES.length} costumes × ${sweepLooks.length} looks × ${MOTIONS.length} moves × ${times.length} moments)`
  );
  void handFree;

  // ---------- 3. Geometry ----------
  section('3. geometry of the fixed shapes');
  const P = (d) => {
    const p = CK.Path.MakeFromSVGString(d);
    if (!p) throw new Error('bad path ' + d);
    return p;
  };
  const union = (ds) => ds.map(P).reduce((a, b) => CK.Path.MakeFromOp(a, b, CK.PathOp.Union));
  const leftOver = (region, cover) => {
    const rest = CK.Path.MakeFromOp(region, cover, CK.PathOp.Difference);
    const b = rest.computeTightBounds();
    return rest.isEmpty() || b[2] - b[0] < 0.05 || b[3] - b[1] < 0.05 ? null : [...b].map((v) => +v.toFixed(2));
  };
  const circlePath = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const ellipse = (x, y, rx, ry) => `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
  const head = P(circlePath(0, 0, 8.5));
  const fills = (layers) => (layers ?? []).filter((l) => !l.stroke && (l.alpha ?? 1) === 1 && !l.when).map((l) => l.d);
  // See-through fills (tinted visor and goggle lenses), which the eyes show behind.
  const tints = (layers) => (layers ?? []).filter((l) => !l.stroke && (l.alpha ?? 1) < 1 && !l.when).map((l) => l.d);
  // The eyes at their widest (surprised), and the mouth at its widest (a grin, y 3.9..7.5).
  const eyes = union([ellipse(-3, 0.6, 1.1, 1.63), ellipse(3, 0.6, 1.1, 1.63)]);
  const face = union([ellipse(-3, 0.6, 1.1, 1.63), ellipse(3, 0.6, 1.1, 1.63), ellipse(0, 5.5, 2.6, 2)]);
  // Stroked headgear outlines (rims, trims) as filled outlines, so they count when checking the face is
  // clear; faint glints on a lens (alpha under 0.75) don't hide anything.
  const strokes = (layers) =>
    (layers ?? [])
      .filter((l) => l.stroke && (l.alpha ?? 1) >= 0.75 && !l.when)
      .map((l) => {
        if (l.at) throw new Error('moved stroked head layers are not measured: ' + l.d);
        return P(l.d).makeStroked({
          width: l.stroke,
          cap: l.butt ? CK.StrokeCap.Butt : CK.StrokeCap.Round,
          join: CK.StrokeJoin.Round,
        });
      });
  for (const costume of COSTUMES) {
    const spec = COSTUME_SPECS[costume];
    const cover = fills(spec.layers.head).length ? union(fills(spec.layers.head)) : null;
    // Nothing opaque over the eyes or mouth, in any costume.
    const opaque = [...(cover ? [cover] : []), ...strokes(spec.layers.head)];
    const hidden = opaque.length
      ? CK.Path.MakeFromOp(
          face,
          opaque.reduce((a, b) => CK.Path.MakeFromOp(a, b, CK.PathOp.Union)),
          CK.PathOp.Intersect
        )
      : null;
    if (hidden && !hidden.isEmpty()) {
      const b = hidden.computeTightBounds();
      if (b[2] - b[0] > 0.05 && b[3] - b[1] > 0.05)
        fail('headgear over the eyes or mouth', `${costume} ${[...b].map((v) => +v.toFixed(2))}`);
    }
    if (spec.head === 'shell') {
      const w = spec.window;
      const must = CK.Path.MakeFromOp(
        head,
        union([`M-20 -20H20V${w.brow}H-20Z`, `M-20 -20H${-w.inner}V${w.jaw}H-20Z`, `M${w.inner} -20H20V${w.jaw}H${w.inner}Z`]),
        CK.PathOp.Intersect
      );
      const rest = leftOver(must, cover);
      if (rest) fail('helmet/cowl leaves scalp showing', `${costume} ${rest}`);
      else console.log(`${costume}: covers the head above y=${w.brow} and outside ±${w.inner} down to y=${w.jaw} (hair hidden)`);
    } else if (!spec.glasses) {
      const lens = tints(spec.layers.head);
      const rest = lens.length ? leftOver(eyes, union(lens)) : 'no lens';
      if (rest) fail('tinted lens misses the eyes', `${costume} ${rest}`);
      else console.log(`${costume}: see-through lens over both eyes in every expression (glasses hidden, hair kept)`);
    }
    if (costume === 'weather') {
      const circlet = P(spec.layers.head[0].d);
      const out = leftOver(circlet, head);
      const b = circlet.computeTightBounds();
      if (out) fail('circlet off the head', `${out}`);
      if (b[3] > -1.7) fail('circlet over the eyes or brows', `bottom ${b[3]}`);
      if (!out && b[3] <= -1.7)
        console.log(
          `weather: circlet on the head (y ${b[1].toFixed(1)}..${b[3].toFixed(1)}), above the eyes, drawn over every hair style`
        );
    }
    // Capes, wings and coat tails end above the ground (the feet are at y ≈ 19.2 in the body frame).
    for (const l of spec.layers.back ?? []) {
      const b = boundsOf(CK, l.d);
      if (b[3] > 20) fail('back piece reaches the ground', `${costume} ${b[3]}`);
    }
  }

  // ---------- 4. No costume: unchanged ----------
  if (baselineDir) {
    section('4. no costume: identical to the renderer before costumes');
    const old = app(path.resolve(baselineDir, 'character-canvas.tsx'));
    const oldRig = app(path.resolve(baselineDir, 'rig.ts'));
    const newRig = app('components/character/rig.ts');
    const looks = [
      L.busy,
      ...L.faces,
      ...character.TOPS.flatMap((top) =>
        character.BOTTOMS.flatMap((bottom) =>
          character.FITS.map((fit) => ({
            ...L.busy,
            top,
            bottom,
            topFit: fit,
            bottomFit: fit,
            hair: 'longcurly',
            watch: 'ring',
            pets: ['tabbycat', 'goldendog', 'horse', 'canary'],
          }))
        )
      ),
    ];
    let compared = 0;
    const ser = (calls) =>
      calls.map((c) =>
        [
          c.op,
          c.args.map((a) => (typeof a === 'number' ? +a.toFixed(4) : a)).join(','),
          c.shape ?? '',
          c.paint ? `${c.paint.color}/${c.paint.alpha}/${c.paint.stroke}/${c.paint.cap}` : '',
        ].join(' ')
      );
    for (const look of looks) {
      for (const motion of MOTIONS) {
        for (const t of QUICK ? [0.4] : [0.1, 0.9, 2.3]) {
          for (const medal of [undefined, 2]) {
            const shown = motion.startsWith('e-') ? { ...look, pets: [] } : look;
            const rigLook = { ...shown, idle: motion };
            const Fo = oldRig.sceneFrame(rigLook, t, 0.4);
            const Fn = newRig.sceneFrame(rigLook, t, 0.4);
            for (const k of Object.keys(Fo)) if (Fo[k] !== Fn[k]) fail('rig changed', `${motion} ${k}`);
            const a = recordingCanvas(fake.checkNum);
            const b = recordingCanvas(fake.checkNum);
            old.__drawScene(a, Fo, old.__makeKit(shown, motion, medal));
            canvasMod.__drawScene(b, Fn, canvasMod.__makeKit(shown, motion, medal, null));
            const sa = ser(a.calls);
            const sb = ser(b.calls);
            compared++;
            if (sa.length !== sb.length || sa.some((x, i) => x !== sb[i])) {
              const i = sa.findIndex((x, j) => x !== sb[j]);
              fail('no-costume render changed', `${motion} t=${t} top=${look.top}: #${i} ${sa[i]} → ${sb[i]}`);
            }
          }
        }
      }
    }
    console.log(`${compared.toLocaleString()} scenes compared call by call with the old renderer`);
  }

  // ---------- 5. Power moves keep the face in view ----------
  section('5. power effects keep the face in view (real drawing, with and without the effects)');
  const faceCheck = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'power-face.js')], {
    encoding: 'utf8',
  });
  process.stdout.write(
    faceCheck.stdout
      .split('\n')
      .filter((l) => !l.includes('deprecated'))
      .join('\n')
  );
  if (faceCheck.status !== 0)
    fail(
      'power effects over the face',
      (faceCheck.stderr || 'see above')
        .split('\n')
        .filter((l) => !l.includes('deprecated'))
        .join(' ')
        .slice(0, 300)
    );

  section('result');
  if (failures) {
    for (const [kind, list] of failed) console.log(`FAIL ${kind}:\n  ${list.join('\n  ')}`);
    console.log(`\n${failures} failures`);
    process.exit(1);
  }
  console.log('all checks passed');
}

const boundsCache = new Map();
function boundsOf(CK, d) {
  let b = boundsCache.get(d);
  if (!b) {
    b = [...CK.Path.MakeFromSVGString(d).computeTightBounds()];
    boundsCache.set(d, b);
  }
  return b;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
