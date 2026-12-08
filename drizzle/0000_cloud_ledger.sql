CREATE TABLE `maple_entries` (
  `owner` text NOT NULL,
  `id` text NOT NULL,
  `payload` text NOT NULL,
  `revision` integer NOT NULL DEFAULT 1,
  `deleted` integer NOT NULL DEFAULT 0,
  PRIMARY KEY (`owner`, `id`)
);
