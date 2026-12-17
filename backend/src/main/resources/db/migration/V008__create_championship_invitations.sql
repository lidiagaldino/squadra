CREATE TABLE championship_invitations (
    id UUID PRIMARY KEY,
    championship_id UUID NOT NULL,
    invited_by_user_id UUID NOT NULL,
    recipient_user_id UUID NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    declined_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    replaced_at TIMESTAMPTZ,
    CONSTRAINT fk_championship_invitations_championship
        FOREIGN KEY (championship_id) REFERENCES championships (id) ON DELETE RESTRICT,
    CONSTRAINT fk_championship_invitations_inviter
        FOREIGN KEY (invited_by_user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_championship_invitations_recipient
        FOREIGN KEY (recipient_user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT ck_championship_invitations_not_self
        CHECK (invited_by_user_id <> recipient_user_id),
    CONSTRAINT ck_championship_invitations_status
        CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED', 'REPLACED')),
    CONSTRAINT ck_championship_invitations_seven_day_expiration
        CHECK (expires_at = created_at + INTERVAL '168 hours'),
    CONSTRAINT ck_championship_invitations_state_timestamps
        CHECK (
            (status = 'PENDING'
                AND accepted_at IS NULL AND declined_at IS NULL
                AND revoked_at IS NULL AND replaced_at IS NULL)
            OR (status = 'ACCEPTED'
                AND accepted_at IS NOT NULL AND accepted_at >= created_at AND declined_at IS NULL
                AND revoked_at IS NULL AND replaced_at IS NULL)
            OR (status = 'DECLINED'
                AND declined_at IS NOT NULL AND declined_at >= created_at AND accepted_at IS NULL
                AND revoked_at IS NULL AND replaced_at IS NULL)
            OR (status = 'REVOKED'
                AND revoked_at IS NOT NULL AND revoked_at >= created_at AND accepted_at IS NULL
                AND declined_at IS NULL AND replaced_at IS NULL)
            OR (status = 'REPLACED'
                AND replaced_at IS NOT NULL AND replaced_at >= created_at AND accepted_at IS NULL
                AND declined_at IS NULL AND revoked_at IS NULL)
        )
);

CREATE UNIQUE INDEX uq_championship_invitations_pending_recipient
    ON championship_invitations (championship_id, recipient_user_id)
    WHERE status = 'PENDING';

CREATE INDEX idx_championship_invitations_championship_created_id
    ON championship_invitations (championship_id, created_at DESC, id DESC);

CREATE INDEX idx_championship_invitations_recipient_created_id
    ON championship_invitations (recipient_user_id, created_at DESC, id DESC);

CREATE FUNCTION protect_championship_invitation_lifecycle()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'PENDING'
           OR NEW.accepted_at IS NOT NULL
           OR NEW.declined_at IS NOT NULL
           OR NEW.revoked_at IS NOT NULL
           OR NEW.replaced_at IS NOT NULL THEN
            RAISE EXCEPTION 'New invitations must start pending'
                USING ERRCODE = '23514',
                      CONSTRAINT = 'ck_championship_invitations_initial_state';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM championship_members
            WHERE championship_id = NEW.championship_id
              AND user_id = NEW.invited_by_user_id
              AND role = 'OWNER'
        ) THEN
            RAISE EXCEPTION 'Only the championship owner may invite collaborators'
                USING ERRCODE = '23514',
                      CONSTRAINT = 'ck_championship_invitations_owner_inviter';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM championship_members
            WHERE championship_id = NEW.championship_id
              AND user_id = NEW.recipient_user_id
        ) THEN
            RAISE EXCEPTION 'An active championship member cannot be invited'
                USING ERRCODE = '23514',
                      CONSTRAINT = 'ck_championship_invitations_recipient_not_member';
        END IF;

        RETURN NEW;
    END IF;

    IF NEW.id <> OLD.id
       OR NEW.championship_id <> OLD.championship_id
       OR NEW.invited_by_user_id <> OLD.invited_by_user_id
       OR NEW.recipient_user_id <> OLD.recipient_user_id
       OR NEW.created_at <> OLD.created_at
       OR NEW.expires_at <> OLD.expires_at THEN
        RAISE EXCEPTION 'Invitation identity and creation fields are immutable'
            USING ERRCODE = '23514',
                  CONSTRAINT = 'ck_championship_invitations_immutable_fields';
    END IF;

    IF OLD.status <> 'PENDING'
       OR NEW.status NOT IN ('ACCEPTED', 'DECLINED', 'REVOKED', 'REPLACED') THEN
        RAISE EXCEPTION 'Invitation state transition is not allowed'
            USING ERRCODE = '23514',
                  CONSTRAINT = 'ck_championship_invitations_state_transition';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_championship_invitation_lifecycle
    BEFORE INSERT OR UPDATE ON championship_invitations
    FOR EACH ROW
    EXECUTE FUNCTION protect_championship_invitation_lifecycle();
