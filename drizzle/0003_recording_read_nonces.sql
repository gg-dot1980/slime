CREATE TABLE IF NOT EXISTS `recording_read_nonces` (
	`reader` text NOT NULL,
	`nonce` text NOT NULL,
	`expires` integer NOT NULL,
	PRIMARY KEY(`reader`, `nonce`)
);
