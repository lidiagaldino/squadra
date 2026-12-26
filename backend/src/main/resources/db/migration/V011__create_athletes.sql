ALTER TABLE championship_member_permissions
    DROP CONSTRAINT ck_championship_member_permissions_code;

ALTER TABLE championship_member_permissions
    ADD CONSTRAINT ck_championship_member_permissions_code
        CHECK (permission_code IN (
            'EDIT_CHAMPIONSHIP',
            'MANAGE_CATEGORIES',
            'MANAGE_TEAMS',
            'MANAGE_ATHLETES'
        ));

CREATE TABLE athletes (
    id UUID PRIMARY KEY,
    championship_id UUID NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    canonical_name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_athletes_championship
        FOREIGN KEY (championship_id) REFERENCES championships (id) ON DELETE RESTRICT,
    CONSTRAINT uq_athletes_championship_id UNIQUE (championship_id, id),
    CONSTRAINT ck_athletes_full_name_length
        CHECK (char_length(full_name) BETWEEN 2 AND 120),
    CONSTRAINT ck_athletes_full_name_normalized
        CHECK (full_name !~ '^[[:space:]]|[[:space:]]$' AND full_name !~ '[[:space:]]{2,}'),
    CONSTRAINT ck_athletes_canonical_name
        CHECK (canonical_name = lower(full_name) AND btrim(canonical_name) <> ''),
    CONSTRAINT ck_athletes_version_nonnegative CHECK (version >= 0)
);

CREATE INDEX ix_athletes_championship_canonical_name_id
    ON athletes (championship_id, canonical_name, id);

ALTER TABLE business_audit_events
    DROP CONSTRAINT ck_business_audit_events_resource_type,
    DROP CONSTRAINT ck_business_audit_events_action;

ALTER TABLE business_audit_events
    ADD CONSTRAINT ck_business_audit_events_resource_type
        CHECK (resource_type IN ('CATEGORY', 'TEAM', 'ATHLETE')),
    ADD CONSTRAINT ck_business_audit_events_action
        CHECK (action IN (
            'CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DELETED',
            'TEAM_CREATED', 'TEAM_UPDATED', 'TEAM_DELETED',
            'ATHLETE_CREATED', 'ATHLETE_UPDATED', 'ATHLETE_DELETED'
        ));
