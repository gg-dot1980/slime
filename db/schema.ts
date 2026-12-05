import { sqliteTable, text, integer, real, primaryKey, index } from 'drizzle-orm/sqlite-core';
export const devices=sqliteTable('devices',{id:text('id').primaryKey(),nickname:text('nickname').notNull(),created:integer('created').notNull()});
export const runs=sqliteTable('runs',{id:text('id').primaryKey(),device:text('device').notNull(),day:text('day').notNull(),version:text('version').notNull().default('unknown'),started:integer('started').notNull(),completed:integer('completed').notNull().default(0)});
export const scores=sqliteTable('daily_scores',{day:text('day').notNull(),device:text('device').notNull(),size:integer('size').notNull(),eaten:integer('eaten').notNull(),seconds:real('seconds').notNull(),updated:integer('updated').notNull()},t=>[primaryKey({columns:[t.day,t.device]}),index('idx_daily_scores_order').on(t.day,t.size,t.eaten,t.seconds)]);

export const versionScores=sqliteTable('daily_version_scores',{day:text('day').notNull(),device:text('device').notNull(),version:text('version').notNull(),size:integer('size').notNull(),eaten:integer('eaten').notNull(),seconds:real('seconds').notNull(),updated:integer('updated').notNull()},t=>[primaryKey({columns:[t.day,t.device,t.version]})]);

// Player-input recorder (/record). One row per game run; events are stored in ordered JSON chunks.
// The Worker also creates these with CREATE TABLE IF NOT EXISTS on first use (src/recorder-api.js).
export const recordings=sqliteTable('recordings',{id:text('id').primaryKey(),token:text('token').notNull(),recorder:text('recorder').notNull(),day:text('day').notNull(),version:text('version').notNull(),label:text('label').notNull().default(''),client:text('client').notNull().default('{}'),started:integer('started').notNull(),updated:integer('updated').notNull(),chunks:integer('chunks').notNull().default(0),events:integer('events').notNull().default(0),result:text('result'),size:real('size'),eaten:integer('eaten'),seconds:real('seconds'),ended:integer('ended')},t=>[index('idx_recordings_version_started').on(t.version,t.started),index('idx_recordings_recorder_day').on(t.recorder,t.day)]);
export const recordingChunks=sqliteTable('recording_chunks',{recording:text('recording').notNull(),seq:integer('seq').notNull(),created:integer('created').notNull(),events:integer('events').notNull(),data:text('data').notNull()},t=>[primaryKey({columns:[t.recording,t.seq]})]);

export const recordingReadNonces = sqliteTable('recording_read_nonces', {
  reader: text('reader').notNull(),
  nonce: text('nonce').notNull(),
  expires: integer('expires').notNull()
}, t => [primaryKey({columns: [t.reader, t.nonce]})]);
