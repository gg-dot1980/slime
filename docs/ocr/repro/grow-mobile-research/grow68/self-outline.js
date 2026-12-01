// A pale player can split into elongated components at grid lines. Confirm
// player fill, its white rim and empty arena across the claimed outer body.
function selfOutline68(image, radius, part, object) {
  const {x, y, r} = object;
  const distance = Math.hypot(x, y);
  if (!object.npc || object.isRed || object.foodPair67 || object.clipped || object.localReliable ||
      object.geometryAccepted !== 0 || part.r < .4 * radius ||
      Math.max(part.bw, part.bh) < 1.5 * Math.min(part.bw, part.bh) ||
      distance < .5 * radius || distance >= radius) return false;
  const {width, height, data} = image;
  function pixel(dx, dy) {
    const px = Math.round(width / 2 + dx), py = Math.round(height / 2 + dy);
    if (px < 0 || px >= width || py < 0 || py >= height) return -1;
    return 4 * (py * width + px);
  }
  const fill = pixel(x, y);
  if (fill < 0 || Math.max(data[fill], data[fill+1], data[fill+2]) < 65) return false;
  function isFill(i) {
    return i >= 0 && Math.abs(data[i] - data[fill]) <= 5 &&
      Math.abs(data[i+1] - data[fill+1]) <= 5 && Math.abs(data[i+2] - data[fill+2]) <= 5;
  }
  let matching = 0;
  for (let j=0; j<16; j++) {
    const angle=j*Math.PI/8;
    if (isFill(pixel(.55*radius*Math.cos(angle), .55*radius*Math.sin(angle)))) matching++;
  }
  if (matching < 12) return false;

  const toward = Math.atan2(y,x), minR = Math.floor(.70*radius), maxR = Math.ceil(1.35*radius);
  const outerRadius = Math.max(r,part.r);
  let confirmed = 0;
  for (let j=-30; j<=30; j++) {
    const angle = j*Math.PI/60;
    const across = distance*Math.sin(angle);
    if (Math.abs(across) >= outerRadius) continue;
    const far = distance*Math.cos(angle) + Math.sqrt(outerRadius**2 - across**2);
    if (far < minR) continue;
    const ux = Math.cos(toward+angle), uy = Math.sin(toward+angle);
    let rim = 0;
    for (let d=minR; d<=maxR; d++) {
      const i = pixel(d*ux,d*uy);
      if (i < 0) return false;
      if (Math.min(data[i],data[i+1],data[i+2]) >= 200 &&
          Math.max(data[i],data[i+1],data[i+2])-Math.min(data[i],data[i+1],data[i+2]) <= 35) {
        rim=d;
        break;
      }
    }
    if (!rim || !isFill(pixel((rim-6)*ux,(rim-6)*uy))) return false;
    // A partly exposed NPC must remain eligible even when its inner portion
    // lies under the player. Reject on any visible mass beyond the white rim.
    const end = Math.ceil(Math.max(rim+13,far+2));
    for (let d=rim+Math.max(6,Math.ceil(.055*radius)); d<=end; d+=2) {
      const i=pixel(ux*d,uy*d);
      if (i < 0 || Math.max(data[i], data[i+1], data[i+2]) > 65) return false;
    }
    confirmed++;
  }
  return confirmed >= 7;
}
