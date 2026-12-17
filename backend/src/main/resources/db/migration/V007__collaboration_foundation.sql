ALTER TABLE championship_members
    DROP CONSTRAINT ck_championship_members_owner_role;

ALTER TABLE championship_members
    ADD CONSTRAINT ck_championship_members_role
        CHECK (role IN ('OWNER', 'COLLABORATOR'));

ALTER TABLE championship_members
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0,
    ADD CONSTRAINT ck_championship_members_version_nonnegative
        CHECK (version >= 0);

ALTER TABLE championship_members
    ADD COLUMN updated_at TIMESTAMPTZ;

UPDATE championship_members
SET updated_at = created_at;

ALTER TABLE championship_members
    ALTER COLUMN updated_at SET DEFAULT now(),
    ALTER COLUMN updated_at SET NOT NULL;

CREATE FUNCTION protect_championship_owner_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.role = 'OWNER'
           AND EXISTS (
               SELECT 1
               FROM championships
               WHERE id = OLD.championship_id
           ) THEN
            RAISE EXCEPTION 'Championship owner membership cannot be removed'
                USING ERRCODE = '23514',
                      CONSTRAINT = 'ck_championship_members_owner_immutable';
        END IF;
        RETURN OLD;
    END IF;

    IF OLD.role = 'OWNER' AND NEW.role <> 'OWNER' THEN
        RAISE EXCEPTION 'Championship owner membership cannot be downgraded'
            USING ERRCODE = '23514',
                  CONSTRAINT = 'ck_championship_members_owner_immutable';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_championship_owner_membership
    BEFORE DELETE OR UPDATE OF role ON championship_members
    FOR EACH ROW
    EXECUTE FUNCTION protect_championship_owner_membership();

CREATE TABLE championship_member_permissions (
    championship_id UUID NOT NULL,
    user_id UUID NOT NULL,
    permission_code VARCHAR(40) NOT NULL,
    CONSTRAINT pk_championship_member_permissions
        PRIMARY KEY (championship_id, user_id, permission_code),
    CONSTRAINT fk_championship_member_permissions_membership
        FOREIGN KEY (championship_id, user_id)
        REFERENCES championship_members (championship_id, user_id)
        ON DELETE CASCADE,
    CONSTRAINT ck_championship_member_permissions_code
        CHECK (permission_code = 'EDIT_CHAMPIONSHIP')
);

CREATE FUNCTION require_collaborator_permission_grant()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM championship_members
        WHERE championship_id = NEW.championship_id
          AND user_id = NEW.user_id
          AND role = 'COLLABORATOR'
    ) THEN
        RAISE EXCEPTION 'Explicit permissions may only be assigned to collaborators'
            USING ERRCODE = '23514',
                  CONSTRAINT = 'ck_championship_member_permissions_collaborator';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_require_collaborator_permission_grant
    BEFORE INSERT OR UPDATE ON championship_member_permissions
    FOR EACH ROW
    EXECUTE FUNCTION require_collaborator_permission_grant();

CREATE TABLE access_audit_events (
    id UUID PRIMARY KEY,
    championship_id UUID NOT NULL,
    actor_user_id UUID NOT NULL,
    action VARCHAR(40) NOT NULL,
    target_type VARCHAR(16) NOT NULL,
    target_id UUID NOT NULL,
    permission_changes JSONB NOT NULL DEFAULT '{}'::JSONB,
    justification VARCHAR(500),
    occurred_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_access_audit_events_championship
        FOREIGN KEY (championship_id) REFERENCES championships (id) ON DELETE RESTRICT,
    CONSTRAINT fk_access_audit_events_actor
        FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT ck_access_audit_events_action
        CHECK (action IN (
            'INVITATION_CREATED',
            'INVITATION_REPLACED',
            'INVITATION_ACCEPTED',
            'INVITATION_DECLINED',
            'INVITATION_CANCELLED',
            'PERMISSION_GRANTED',
            'PERMISSION_REVOKED',
            'MEMBER_REMOVED'
        )),
    CONSTRAINT ck_access_audit_events_target_type
        CHECK (
            (action LIKE 'INVITATION_%' AND target_type = 'INVITATION')
            OR (action IN ('PERMISSION_GRANTED', 'PERMISSION_REVOKED', 'MEMBER_REMOVED')
                AND target_type = 'MEMBERSHIP')
        ),
    CONSTRAINT ck_access_audit_events_permission_changes_object
        CHECK (jsonb_typeof(permission_changes) = 'object'),
    CONSTRAINT ck_access_audit_events_justification
        CHECK (
            (action NOT IN ('PERMISSION_GRANTED', 'PERMISSION_REVOKED', 'MEMBER_REMOVED')
                OR (justification IS NOT NULL AND btrim(justification) <> ''))
            AND (justification IS NULL
                OR (btrim(justification) <> '' AND char_length(justification) <= 500))
        )
);

CREATE FUNCTION reject_access_audit_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Access audit events are append-only'
        USING ERRCODE = '55000',
              CONSTRAINT = 'ck_access_audit_events_append_only';
END;
$$;

CREATE TRIGGER trg_access_audit_events_append_only
    BEFORE UPDATE OR DELETE ON access_audit_events
    FOR EACH ROW
    EXECUTE FUNCTION reject_access_audit_event_mutation();

CREATE TRIGGER trg_access_audit_events_no_truncate
    BEFORE TRUNCATE ON access_audit_events
    FOR EACH STATEMENT
    EXECUTE FUNCTION reject_access_audit_event_mutation();
