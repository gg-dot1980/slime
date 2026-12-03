// Installed before the original document registers any input handlers.
(() => {
  if (window === top || window.frameElement?.id !== 'game') return;
  const serial = (parent.__growTouchDocumentSerial || 0) + 1;
  parent.__growTouchDocumentSerial = serial;
  const changes = [];
  let previous = {x: 0, y: 0, boost: false, end: null};
  let heldDeadline = null;
  const audit = {
    overdueHolds: 0, maxLateMs: 0, droppedExpired: 0, intercepted: 0, unexpectedKeys: 0, blockedKeyboardEvents: 0, untrustedPointers: 0,
    downs: {joy: 0, boost: 0}, moves: {joy: 0, boost: 0},
    ups: {joy: 0, boost: 0}, cancels: {joy: 0, boost: 0}, maxSimultaneous: 0
  };
  const pointers = new Map();
  // This receives requested directions only. Reads for observation and game
  // input are distinct: the runner converts this mailbox to trusted contacts.
  function auditDeadline() {
    if (heldDeadline !== null && pointers.size > 0) {
      const late = performance.now() - heldDeadline;
      if (late > 0) {
        audit.overdueHolds++;
        audit.maxLateMs = Math.max(audit.maxLateMs, late);
        heldDeadline = null;
      }
    }
  }
  function analog(x, y, boost, endEpoch = null) {
    auditDeadline();
    let end = endEpoch === null ? null : endEpoch - performance.timeOrigin;
    if (end !== null && (!Number.isFinite(end) || end - performance.now() <= 150)) {
      x=0; y=0; boost=false; end=null; audit.droppedExpired++;
    }
    if (![x, y].every(Number.isFinite) || Math.hypot(x, y) > 1.000001 || typeof boost !== 'boolean')
      throw Error('Invalid analog joystick command');
    if (x === previous.x && y === previous.y && boost === previous.boost && end === previous.end) return;
    if (x || y || boost) heldDeadline = end;
    previous = {x,y,boost,end};
    changes.push({...previous, at: performance.now()});
  }
  const clear = () => analog(0,0,false);
  for (const type of ['keydown', 'keypress', 'keyup']) {
    window.addEventListener(type, event => {
      audit.blockedKeyboardEvents++;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }
  const fields = {
    pointerdown: 'downs', pointermove: 'moves', pointerup: 'ups', pointercancel: 'cancels'
  };
  for (const [type, field] of Object.entries(fields)) {
    window.addEventListener(type, event => {
      const target = pointers.get(event.pointerId) ?? event.target.closest?.('#joy,#boost')?.id;
      if (!target) return;
      auditDeadline();
      if (!event.isTrusted || event.pointerType !== 'touch') {
        audit.untrustedPointers++;
        return;
      }
      audit[field][target]++;
      if (type === 'pointerdown') pointers.set(event.pointerId, target);
      if (type === 'pointerup' || type === 'pointercancel') pointers.delete(event.pointerId);
      if (!pointers.size) heldDeadline = null;
      audit.maxSimultaneous = Math.max(audit.maxSimultaneous, pointers.size);
    }, {capture: true, passive: true});
  }
  window.addEventListener('blur', clear);
  window.addEventListener('pagehide', clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  const snapshot = () => ({
    ...audit, serial, active: [...pointers.values()].sort(),
    nub: (() => {
      const el = document.getElementById('nub');
      if (!el) return null;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform);
      return [matrix.e, matrix.f];
    })()
  });
  window.__growTouchBridge = {
    analog,
    read() {
      auditDeadline();
      if (previous.end !== null && previous.end - performance.now() <= 150) clear();
      return {audit: snapshot(), now: performance.now(), changes: changes.splice(0)};
    },
    snapshot,
    clear() { clear(); changes.length = 0; }
  };
})();
