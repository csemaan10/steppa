// Renders contact sheets of the real renderer (drawScene through CanvasKit) to PNG, to look at:
//   node scripts/costume-check/render.js <out-dir> [sheet ...]
// Sheets: overview (costume × pose), hair (costume × hair style), face (costume × face extras),
// motions-<costume> (every move), plain (no costume, to compare with the app as it was), powers
// (each costume's power move through its loop, the whole scene), power-<costume> (one, bigger).

/* global Buffer */
const fs = require('fs');
const path = require('path');
const { app, pickCanvasKit } = require('./load');
const { looksFor, MOTIONS } = require('./looks');

// Rig units shown per cell (x from 2 to 58, y from -2 to 60), or just the heads for *-heads sheets.
const VIEWS = {
  full: { x: 2, y: -2, w: 56, h: 62, scale: 3 },
  head: { x: 12, y: 4, w: 36, h: 34, scale: 5 },
  // The whole scene, as CharacterCanvas shows it.
  scene: { x: -30, y: 0, w: 120, h: 60, scale: 2.2 },
  big: { x: -30, y: 0, w: 120, h: 60, scale: 4 },
};
let V = VIEWS.full;

async function main() {
  const [outDir, ...names] = process.argv.slice(2);
  if (!outDir) throw new Error('usage: render.js <out-dir> [sheet ...]');
  fs.mkdirSync(outDir, { recursive: true });
  const { CK, Skia } = await pickCanvasKit();
  const { sceneFrame, POWER_MOTION, POWER_SECONDS } = app('components/character/rig.ts');
  const canvasMod = app('components/character/character-canvas.tsx');
  const { COSTUMES } = app('lib/costumes.ts');
  const { HAIR_STYLES } = app('lib/character.ts');
  const L = looksFor(app('lib/character.ts'));

  const kits = new Map();
  const drawCell = (canvas, c, col, row) => {
    const idle = c.motion ?? c.look.idle;
    const look = c.costume ? app('components/character/costumes/specs.ts').dressLook(c.look, c.costume) : c.look;
    const key = JSON.stringify([look, idle, c.medal, c.costume]);
    let kit = kits.get(key);
    if (!kit) {
      kit = canvasMod.__makeKit(idle.startsWith('e-') ? { ...look, pets: [] } : look, idle, c.medal, c.costume);
      kits.set(key, kit);
    }
    const rigLook = { ...look, idle, pets: idle.startsWith('e-') ? [] : look.pets };
    const F = sceneFrame(rigLook, c.t ?? 0.4, c.seed ?? 0.3);
    canvas.save();
    canvas.translate(col * V.w * V.scale, row * V.h * V.scale);
    canvas.clipRect(Skia.XYWHRect(0, 0, V.w * V.scale, V.h * V.scale), 1, true);
    canvas.scale(V.scale, V.scale);
    canvas.translate(-V.x, -V.y);
    canvasMod.__drawScene(canvas, F, kit);
    canvas.restore();
  };

  const sheets = {
    overview: () =>
      COSTUMES.map((costume) =>
        [
          { motion: 'smile', t: 0.2 },
          { motion: 'walk', t: 0.25 },
          { motion: 'cheer', t: 0.22, medal: 0 },
          { motion: 'cheer', t: 0.7 },
          { motion: 'sad', t: 0.5 },
          { motion: 'hero', t: 0.5 },
          { motion: 'e-fly', t: 0.5 },
          { motion: 'meditate', t: 0.5 },
          { motion: 'lounge', t: 0.5 },
        ].map((m) => ({ costume, look: L.busy, ...m }))
      ),
    hair: () =>
      COSTUMES.map((costume) => HAIR_STYLES.map((hair) => ({ costume, look: { ...L.busy, hair }, motion: 'smile', t: 0.2 }))),
    'face-heads': () => COSTUMES.map((costume) => L.faces.map((look) => ({ costume, look, motion: 'smile', t: 0.6 }))),
    'hair-heads': () =>
      COSTUMES.map((costume) =>
        HAIR_STYLES.map((hair) => ({ costume, look: { ...L.busy, hair, pets: [] }, motion: 'smile', t: 0.2 }))
      ),
    face: () => COSTUMES.map((costume) => L.faces.map((look) => ({ costume, look, motion: 'smile', t: 0.6 }))),
    plain: () => [HAIR_STYLES.map((hair) => ({ costume: null, look: { ...L.busy, hair }, motion: 'smile', t: 0.2 }))],
  };
  // Each power at evenly spread moments of its loop.
  const powerRow = (costume, n, look = L.busy) => {
    const motion = POWER_MOTION[costume];
    return Array.from({ length: n }, (_, i) => ({ costume, look, motion, t: (POWER_SECONDS[motion] * (i + 0.5)) / n, seed: 0.3 }));
  };
  sheets.powers = () => COSTUMES.map((costume) => powerRow(costume, 8));
  // Mr Doom's unmask through its run, on a few looks, then the power move's first moment.
  const { UNMASK_SECONDS } = app('components/character/rig.ts');
  sheets.unmask = () =>
    [L.busy, ...L.faces.slice(0, 3)].map((look) => [
      ...Array.from({ length: 7 }, (_, i) => ({
        costume: 'ironmask',
        look,
        motion: 'unmask',
        t: (UNMASK_SECONDS * i) / 6,
        seed: 0.3,
      })),
      { costume: 'ironmask', look, motion: 'pw-ironmask', t: 0, seed: 0.3 },
    ]);
  for (const costume of COSTUMES) {
    sheets['power-' + costume] = () => [0, 1, 2].map((r) => powerRow(costume, 12).slice(r * 4, r * 4 + 4));
    sheets['motions-' + costume] = () => {
      const rows = [];
      for (let i = 0; i < MOTIONS.length; i += 12) {
        rows.push(
          MOTIONS.slice(i, i + 12).map((motion) => ({ costume, look: L.busy, motion, t: motion.startsWith('e-') ? 0.9 : 0.55 }))
        );
      }
      return rows;
    };
  }

  for (const name of names.length ? names : ['overview', 'hair', 'face']) {
    const rows = sheets[name]();
    V = name.endsWith('-heads') ? VIEWS.head : name === 'powers' ? VIEWS.scene : name.startsWith('power-') ? VIEWS.big : VIEWS.full;
    const cols = Math.max(...rows.map((r) => r.length));
    const W = cols * V.w * V.scale;
    const H = rows.length * V.h * V.scale;
    const surface = Skia.Surface.Make(W, H);
    const canvas = surface.getCanvas();
    const bg = Skia.Paint();
    bg.setColor(Skia.Color('#DDE3EA'));
    canvas.drawRect(Skia.XYWHRect(0, 0, W, H), bg);
    const alt = Skia.Paint();
    alt.setColor(Skia.Color('#CDD5DE'));
    rows.forEach((r, row) =>
      r.forEach((c, col) => {
        if ((row + col) % 2)
          canvas.drawRect(Skia.XYWHRect(col * V.w * V.scale, row * V.h * V.scale, V.w * V.scale, V.h * V.scale), alt);
        drawCell(canvas, c, col, row);
      })
    );
    surface.flush();
    const png = surface.makeImageSnapshot().encodeToBytes();
    fs.writeFileSync(path.join(outDir, name + '.png'), Buffer.from(png));
    console.log('wrote', path.join(outDir, name + '.png'), `${cols}×${rows.length}`);
  }
  void CK;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
