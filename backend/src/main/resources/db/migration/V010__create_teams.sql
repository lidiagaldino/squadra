ALTER TABLE categories
    ADD CONSTRAINT uq_categories_championship_id UNIQUE (championship_id, id);

CREATE TABLE teams (
    id UUID PRIMARY KEY,
    championship_id UUID NOT NULL,
    category_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    canonical_name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_teams_championship
        FOREIGN KEY (championship_id) REFERENCES championships (id) ON DELETE RESTRICT,
    CONSTRAINT fk_teams_category_championship
        FOREIGN KEY (championship_id, category_id)
        REFERENCES categories (championship_id, id) ON DELETE RESTRICT,
    CONSTRAINT ck_teams_name_length CHECK (char_length(name) BETWEEN 2 AND 100),
    CONSTRAINT ck_teams_name_normalized
        CHECK (name !~ '^[[:space:]]|[[:space:]]$' AND name !~ '[[:space:]]{2,}'),
    CONSTRAINT ck_teams_canonical_name
        CHECK (canonical_name = lower(name) AND btrim(canonical_name) <> ''),
    CONSTRAINT ck_teams_version_nonnegative CHECK (version >= 0),
    CONSTRAINT uq_teams_category_canonical_name UNIQUE (category_id, canonical_name)
);

CREATE INDEX ix_teams_championship_category_name_id
    ON teams (championship_id, category_id, canonical_name, id);

CREATE INDEX ix_teams_championship_name_id
    ON teams (championship_id, canonical_name, id);

ALTER TABLE business_audit_events
    DROP CONSTRAINT ck_business_audit_events_resource_type,
    DROP CONSTRAINT ck_business_audit_events_action;

ALTER TABLE business_audit_events
    ADD CONSTRAINT ck_business_audit_events_resource_type
        CHECK (resource_type IN ('CATEGORY', 'TEAM')),
    ADD CONSTRAINT ck_business_audit_events_action
        CHECK (action IN (
            'CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DELETED',
            'TEAM_CREATED', 'TEAM_UPDATED', 'TEAM_DELETED'
        ));
