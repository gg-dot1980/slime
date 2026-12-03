function createEdgeHazardMemory() {
  let tracks = [];
  return (bodies, px, py, size, now) => {
    tracks = tracks.filter(t => now - t.last <= 850);
    const fresh = bodies.filter(b => b.local && b.red && b.r >= size * 1.08 &&
      Math.abs(b.x) <= 330 && Math.abs(b.y) <= 370 &&
      (Math.abs(b.x) >= 160 || Math.abs(b.y) >= 195));
    for (const b of fresh) {
      const x = px + b.x, y = py + b.y;
      let nearest, best = 64;
      for (const t of tracks) {
        const error = Math.hypot(x - t.x, y - t.y) + Math.abs(t.r - b.r) * .5;
        if (error < best) { best = error; nearest = t; }
      }
      if (nearest && nearest.last === now) continue;
      if (!nearest) {
        tracks.push({x, y, r: b.r, last: now, samples: 1, since: now});
        continue;
      }
      if (now - nearest.last > 250) {
        nearest.samples = 0;
        nearest.since = now;
      }
      nearest.x = .5 * nearest.x + .5 * x;
      nearest.y = .5 * nearest.y + .5 * y;
      nearest.r = b.r;
      nearest.last = now;
      nearest.samples++;
    }
    const visibleHazard = bodies.some(b => b.local && b.red && b.r >= size * 1.08);
    for (const t of tracks) {
      const age = now - t.last;
      if (age <= 0 || t.samples < 3 || t.last - t.since < 150 || t.r < size * 1.08) continue;
      const x = t.x - px, y = t.y - py;
      if (bodies.some(b => b.r >= size * 1.08 && Math.hypot(b.x - x, b.y - y) < 90)) continue;
      if (bodies.some(b => b.confirmedSafeOptical && Math.hypot(b.x - x, b.y - y) < 30)) {
        t.samples = 0;
        continue;
      }
      if (!visibleHazard && Math.hypot(x, y) < .72 * (t.r + size) + 220)
        bodies.push({x, y, r: t.r, vx: 0, vy: 0, red: true, retainedEdge: true, dangerChance: .35});
    }
  };
}
