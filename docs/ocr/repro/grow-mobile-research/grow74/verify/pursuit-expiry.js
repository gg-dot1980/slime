// Absolute deadlines are expressed in the same performance.now() clock passed to the planner.
// Release one decision interval plus 50 ms early, allowing time for the trusted transport.
function createPursuitGuard(now, schedule, cancel, send) {
  const releaseLeadMs = 150;
  let timer = null, deadline = null, revision = 0;
  function invalidate() {
    revision++;
    if (timer !== null) cancel(timer);
    timer = null;
    deadline = null;
  }
  function release() {
    invalidate();
    send(0, 0, false, null);
  }
  function beforeDecision() {
    // Vision work runs on the page thread. Release the previous pursuit before
    // entering the permitted 200 ms computation window when its lease is short.
    if (deadline !== null && deadline - now() <= releaseLeadMs + 200) release();
  }
  function submit(move) {
    const end = move.uncertainUntil ?? null;
    if (!move.active || (end !== null && (!Number.isFinite(end) || end - now() <= releaseLeadMs))) {
      release();
      return;
    }
    invalidate();
    const current = revision;
    deadline = end;
    if (end !== null) {
      timer = schedule(() => { if (current === revision) release(); }, Math.max(0,end-now()-releaseLeadMs));
    }
    send(move.x, move.y, move.boost ?? move.active, end);
  }
  return {release, beforeDecision, submit};
}
