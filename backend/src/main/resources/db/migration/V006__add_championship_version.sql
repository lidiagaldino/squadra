ALTER TABLE championships
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

ALTER TABLE championships
    ADD CONSTRAINT ck_championship_version_nonnegative CHECK (version >= 0);
