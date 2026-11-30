(() => {
  const d = document.querySelector('#game').contentDocument;
  const canvas = d.querySelector('#world');
  const ctx = canvas.getContext('2d');
  const small = {width:384, height:467, left:9, top:75};
  function prey(image, masks, size, centerX, centerY) {
    const w = image.width, h = image.height;
    return components(image,w,h,1,masks)
      .filter(p => p.r >= 20 && !p.clipped &&
        Math.min(p.bw,p.bh)/Math.max(p.bw,p.bh) >= .8 &&
        p.area/(p.bw*p.bh) >= .55 &&
        Math.hypot(p.x-centerX,p.y-centerY) >= size+p.r+3 &&
        hasSlimeLabel(image,w,h,p) && !hasDangerLabel(image,w,h,p,1))
      .map(p => ({x:p.x-centerX,y:p.y-centerY,r:p.r,hue:p.hue,
        upper:Math.max(p.r*1.1,(p.r+6)/.808)}))
      .filter(p => p.upper * 1.08 <= size - .5);
  }
  function pair(source, size) {
    const w=source.canvas.width,h=source.canvas.height;
    if(w!==402||h!==618) throw Error('Unexpected wide canvas');
    const masks=canvasUiMasks(w,h);
    const wide=prey(source.getImageData(0,0,w,h),masks,size,w/2,h/2);
    const translated=masks.map(m => ({...m,x:m.x-small.left,y:m.y-small.top}));
    const narrow=prey(source.getImageData(small.left,small.top,small.width,small.height),
      translated,size,w/2-small.left,h/2-small.top);
    const unique = wide.filter(p => !narrow.some(q => Math.hypot(q.x-p.x,q.y-p.y)<=12 &&
      Math.abs(p.r-q.r)<=Math.max(3,p.r*.12)));
    const clippedByCrop = unique.filter(p =>
      Math.abs(p.x)+p.r >= small.width/2-2 ||
      p.y+p.r >= small.top+small.height-h/2-2 ||
      p.y-p.r <= small.top-h/2+2);
    return {at:performance.now(),size,wide,narrow,clippedByCrop};
  }
  window.viewportPair = size => pair(ctx,size);
  window.viewportPairReference = async ({png,size}) => {
    const image = new Image();
    image.src='data:image/png;base64,'+png;
    await image.decode();
    if(image.width!==small.width || image.height!==small.height) throw Error('Unexpected reference size');
    const reference = document.createElement('canvas');
    reference.width=402;
    reference.height=618;
    const draw = reference.getContext('2d');
    draw.fillStyle='#192a30';
    draw.fillRect(0,0,402,618);
    draw.drawImage(image,small.left,small.top);
    return pair(draw,size);
  };
  window.viewportPairSelfTest = () => {
    const test = document.createElement('canvas');
    test.width=402;
    test.height=618;
    const draw = test.getContext('2d');
    const render = (y, radius) => {
      draw.fillStyle='#192a30';
      draw.fillRect(0,0,402,618);
      draw.fillStyle='#75be87';
      draw.beginPath();
      draw.arc(201,y,radius,0,2*Math.PI);
      draw.fill();
      draw.fillStyle='#fff';
      draw.fillRect(196,y-4,10,8);
      return pair(draw,95);
    };
    const both = render(470,25);
    const wideOnly = render(557,25);
    const tooLarge = render(495,76);
    if(both.wide.length!==1 || both.narrow.length!==1 || both.clippedByCrop.length ||
       wideOnly.wide.length!==1 || wideOnly.narrow.length || wideOnly.clippedByCrop.length!==1 ||
       tooLarge.wide.length || tooLarge.narrow.length) throw Error('Paired viewport self-test failed');
    return true;
  };
})();
