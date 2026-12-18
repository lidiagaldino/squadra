ALTER TABLE championship_member_permissions
    DROP CONSTRAINT ck_championship_member_permissions_code;

ALTER TABLE championship_member_permissions
    ADD CONSTRAINT ck_championship_member_permissions_code
        CHECK (permission_code IN (
            'EDIT_CHAMPIONSHIP',
            'MANAGE_CATEGORIES',
            'MANAGE_TEAMS'
        ));

CREATE TABLE categories (
    id UUID PRIMARY KEY,
    championship_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    canonical_name VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_categories_championship
        FOREIGN KEY (championship_id) REFERENCES championships (id) ON DELETE RESTRICT,
    CONSTRAINT ck_categories_name_length
        CHECK (char_length(name) BETWEEN 2 AND 60),
    CONSTRAINT ck_categories_canonical_name_not_blank
        CHECK (btrim(canonical_name) <> ''),
    CONSTRAINT ck_categories_version_nonnegative
        CHECK (version >= 0),
    CONSTRAINT uq_categories_championship_canonical_name
        UNIQUE (championship_id, canonical_name)
);

CREATE INDEX ix_categories_championship_canonical_name_id
    ON categories (championship_id, canonical_name, id);

CREATE TABLE business_audit_events (
    id UUID PRIMARY KEY,
    championship_id UUID NOT NULL,
    actor_user_id UUID NOT NULL,
    resource_type VARCHAR(24) NOT NULL,
    resource_id UUID NOT NULL,
    action VARCHAR(40) NOT NULL,
    before_after JSONB NOT NULL,
    justification VARCHAR(500) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_business_audit_events_championship
        FOREIGN KEY (championship_id) REFERENCES championships (id) ON DELETE RESTRICT,
    CONSTRAINT fk_business_audit_events_actor
        FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT ck_business_audit_events_resource_type
        CHECK (resource_type = 'CATEGORY'),
    CONSTRAINT ck_business_audit_events_action
        CHECK (action IN ('CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DELETED')),
    CONSTRAINT ck_business_audit_events_before_after_object
        CHECK (jsonb_typeof(before_after) = 'object'),
    CONSTRAINT ck_business_audit_events_justification
        CHECK (btrim(justification) <> '' AND char_length(justification) <= 500)
);

CREATE FUNCTION reject_business_audit_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Business audit events are append-only'
        USING ERRCODE = '55000',
              CONSTRAINT = 'ck_business_audit_events_append_only';
END;
$$;

CREATE TRIGGER trg_business_audit_events_append_only
    BEFORE UPDATE OR DELETE ON business_audit_events
    FOR EACH ROW
    EXECUTE FUNCTION reject_business_audit_event_mutation();

CREATE TRIGGER trg_business_audit_events_no_truncate
    BEFORE TRUNCATE ON business_audit_events
    FOR EACH STATEMENT
    EXECUTE FUNCTION reject_business_audit_event_mutation();
