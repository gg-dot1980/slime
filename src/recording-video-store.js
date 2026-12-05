// The router verifies the recording and the caller before using this store.
const REC_VIDEO_MAX_BYTES = 64 * 1024 * 1024;
const recordingVideoKey = id => 'recording-videos/' + id;
const recordingVideoJson = (value, status = 200, headers = {}) => Response.json(value, {
  status, headers: {'Cache-Control': 'no-store', ...headers}
});

function recordingVideoInfo(object) {
  if (!object) return null;
  return {
    mimeType: object.httpMetadata.contentType,
    bytes: object.size,
    offsetMs: Number(object.customMetadata.offsetMs),
    durationMs: Number(object.customMetadata.durationMs)
  };
}

function recordingVideoMs(request, name, min) {
  const raw = request.headers.get(name);
  if (!/^\d{1,16}$/.test(raw || '')) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= min ? value : null;
}

async function storeRecordingVideo(request, bucket, id) {
  const mimeType = (request.headers.get('Content-Type') || '').split(';', 1)[0].trim().toLowerCase();
  if (mimeType !== 'video/mp4' && mimeType !== 'video/webm') return recordingVideoJson({error: 'unsupported video type'}, 415);
  const offsetMs = recordingVideoMs(request, 'X-Recording-Offset-Ms', 0);
  const durationMs = recordingVideoMs(request, 'X-Recording-Duration-Ms', 1);
  if (offsetMs === null || durationMs === null) return recordingVideoJson({error: 'invalid video timing'}, 400);

  const declared = request.headers.get('Content-Length');
  if (declared !== null && !/^\d+$/.test(declared)) return recordingVideoJson({error: 'invalid video length'}, 400);
  if (Number(declared) > REC_VIDEO_MAX_BYTES) return recordingVideoJson({error: 'video too large'}, 413);
  if (!request.body || (declared !== null && Number(declared) === 0)) return recordingVideoJson({error: 'empty video'}, 400);

  const key = recordingVideoKey(id);
  const existing = await bucket.head(key);
  if (existing) return recordingVideoJson({saved: true, duplicate: true, video: recordingVideoInfo(existing)});

  // Incoming HTTP bodies with Content-Length are length-delimited by Workers
  // and can be streamed directly into R2. R2 requires a known size, so count
  // chunked requests while reading and grow a single buffer up to the same cap.
  let body = request.body;
  if (declared === null) {
    const buffer = new ArrayBuffer(0, {maxByteLength: REC_VIDEO_MAX_BYTES});
    const bytes = new Uint8Array(buffer);
    const reader = body.getReader();
    let size = 0;
    try {
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        const next = size + value.byteLength;
        if (next > REC_VIDEO_MAX_BYTES) {
          await reader.cancel();
          return recordingVideoJson({error: 'video too large'}, 413);
        }
        if (next > buffer.byteLength) buffer.resize(Math.ceil(next / 65536) * 65536);
        bytes.set(value, size);
        size = next;
      }
    } finally {
      reader.releaseLock();
    }
    if (!size) return recordingVideoJson({error: 'empty video'}, 400);
    body = buffer.transferToFixedLength(size);
  }

  const stored = await bucket.put(key, body, {
    onlyIf: new Headers({'If-None-Match': '*'}),
    httpMetadata: {contentType: mimeType, cacheControl: 'no-store'},
    customMetadata: {offsetMs: String(offsetMs), durationMs: String(durationMs)}
  });
  // A racing request may have won the atomic create after the head check.
  const winner = stored || await bucket.head(key);
  if (!winner) throw Error('Video storage unavailable');
  return recordingVideoJson({saved: true, duplicate: !stored, video: recordingVideoInfo(winner)});
}

async function readRecordingVideo(bucket, id, cors) {
  const object = await bucket.get(recordingVideoKey(id));
  if (!object) return recordingVideoJson({error: 'video not found'}, 404, cors);
  return new Response(object.body, {headers: {
    ...cors,
    'Content-Type': object.httpMetadata.contentType,
    'Content-Length': String(object.size),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  }});
}
