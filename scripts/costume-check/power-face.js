// Checks that each costume's power move keeps the face in view: every frame of the loop is drawn
// for real (CanvasKit) with and without the power's own effects, and the eyes and mouth must look
// the same. Run on its own or from check.js:
//
//   node scripts/costume-check/power-face.js
//
// Prints, per power, the most of the face any moment's effects cover and how many moments cover
// any of it. Fails if a moment covers more than MAX_COVER of it, or more than MAX_MOMENTS of the
// moments cover more than a sliver (a beam or bolt passing in front for a frame is allowed).

const { app, pickCanvasKit } = require('./load');
const { looksFor } = require('./looks');

const SCALE = 8;
const MAX_COVER = 0.25;
const SLIVER = 0.05;
const MAX_MOMENTS = 0.1;
const STEPS = 48;

async function main() {
  const { Skia } = await pickCanvasKit();
  const { sceneFrame, POWER_MOTION, POWER_SECONDS } = app('components/character/rig.ts');
  const canvasMod = app('components/character/character-canvas.tsx');
  const { dressLook } = app('components/character/costumes/specs.ts');
  const { COSTUMES } = app('lib/costumes.ts');
  const L = looksFor(app('lib/character.ts'));

  // Points over both eyes and the mouth, in the head's frame.
  const facePts = [];
  for (let y = -1; y <= 7; y += 0.25) {
    for (let x = -4.4; x <= 4.4; x += 0.25) {
      const eye =
        (x - 3) ** 2 / 1.1 ** 2 + (y - 0.6) ** 2 / 1.25 ** 2 <= 1 || (x + 3) ** 2 / 1.1 ** 2 + (y - 0.6) ** 2 / 1.25 ** 2 <= 1;
      const mouth = x ** 2 / 2.3 ** 2 + (y - 4.6) ** 2 / 1.3 ** 2 <= 1;
      if (eye || mouth) facePts.push([x, y]);
    }
  }

  const W = 120 * SCALE;
  const H = 60 * SCALE;
  const surface = Skia.Surface.Make(W, H);
  const render = (F, kit) => {
    const canvas = surface.getCanvas();
    canvas.clear(Skia.Color('#808080'));
    canvas.save();
    canvas.scale(SCALE, SCALE);
    canvas.translate(30, 0);
    canvasMod.__drawScene(canvas, F, kit);
    canvas.restore();
    surface.flush();
    const img = surface.makeImageSnapshot();
    const px = img.readPixels(0, 0);
    img.dispose?.();
    return px;
  };

  let failures = 0;
  for (const costume of COSTUMES) {
    const motion = POWER_MOTION[costume];
    let worst = 0;
    let worstT = 0;
    let covered = 0;
    for (const look of [L.busy, L.faces[3]]) {
      const dressed = dressLook({ ...look, pets: [] }, costume);
      const kit = canvasMod.__makeKit(dressed, motion, undefined, costume);
      const bare = { ...kit, power: null };
      for (let i = 0; i < STEPS; i++) {
        const t = (POWER_SECONDS[motion] * i) / STEPS;
        const F = sceneFrame({ ...dressed, idle: motion }, t, 0.3);
        const a = render(F, kit);
        const b = render(F, bare);
        const deg = (F.headDeg * Math.PI) / 180;
        let changed = 0;
        for (const [fx, fy] of facePts) {
          const x = fx + F.faceDx;
          const sx = F.headX + x * Math.cos(deg) - fy * Math.sin(deg);
          const sy = F.headY + x * Math.sin(deg) + fy * Math.cos(deg);
          const px = Math.round((sx + 30) * SCALE);
          const py = Math.round(sy * SCALE);
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          const o = (py * W + px) * 4;
          if (Math.abs(a[o] - b[o]) + Math.abs(a[o + 1] - b[o + 1]) + Math.abs(a[o + 2] - b[o + 2]) > 60) changed++;
        }
        const cover = changed / facePts.length;
        if (cover > SLIVER) covered++;
        if (cover > worst) {
          worst = cover;
          worstT = t;
        }
      }
    }
    const share = covered / (STEPS * 2);
    const bad = worst > MAX_COVER || share > MAX_MOMENTS;
    if (bad) failures++;
    console.log(
      `${bad ? 'FAIL' : 'ok  '} ${motion}: at most ${(worst * 100).toFixed(0)}% of the face covered (t=${worstT.toFixed(2)}s), ` +
        `${(share * 100).toFixed(0)}% of moments cover more than ${SLIVER * 100}%`
    );
  }
  if (failures) {
    console.log(`\n${failures} power moves cover the face`);
    process.exit(1);
  }
  console.log('power effects keep the face in view');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
