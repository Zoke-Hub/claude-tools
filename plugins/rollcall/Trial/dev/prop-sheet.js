/* RollCall prop sheet (test-only, never shipped). Holds: lays every variant of the given props out in rows on the open project's first set, to look at them together.
   Needs: the running app with ?mock. Gives: window.propSheet(types, { gap, rowGap, time, place }). */
window.propSheet = async (types, o = {}) => {
  window.RCBuilder?.close(); const { FURN } = await import('./../props.js'), m = await import('./../builder.js'), b = m.DEFAULT_BUILD(), gap = o.gap || 2.2, rg = o.rowGap || 2.2;
  Object.assign(b.room, { place: 'out', time: 'midday', ow: 60, od: 60, ground: 'concrete', cloud: 40, sunAz: 30 }, o.room || {});
  types.forEach((t, j) => Object.keys(FURN[t].v).forEach((v, i) => b.items.push({ id: t + v, kind: 'furn', type: t, v, color: FURN[t].color, x: (i - 2) * gap, z: (j - (types.length - 1) / 2) * rg, rot: o.rot ?? 25 })));
  b.items.push({ id: 'shc', kind: 'cam', lens: o.lens || 35, sensor: 'ff', aspect: '16:9', y: o.y || 3.2, tilt: o.tilt ?? -18, dof: false, x: 0, z: o.z || 9, rot: 180 });
  sh().sets[0].build = b; m.open(sh().sets[0].id, { cam: 'shc' }); await new Promise(r => setTimeout(r, 1200)); return b.items.length;
};
