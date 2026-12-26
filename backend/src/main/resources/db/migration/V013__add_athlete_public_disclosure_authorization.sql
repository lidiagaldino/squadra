ALTER TABLE athletes
    ADD COLUMN public_roster_authorized BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN public_roster_authorization_changed_by UUID,
    ADD COLUMN public_roster_authorization_changed_at TIMESTAMPTZ,
    ADD CONSTRAINT fk_athletes_public_authorization_actor
        FOREIGN KEY (public_roster_authorization_changed_by)
        REFERENCES users (id) ON DELETE RESTRICT,
    ADD CONSTRAINT ck_athletes_public_authorization_actor_time
        CHECK ((public_roster_authorization_changed_by IS NULL)
            = (public_roster_authorization_changed_at IS NULL)),
    ADD CONSTRAINT ck_athletes_public_authorization_metadata
        CHECK (NOT public_roster_authorized
            OR (public_roster_authorization_changed_by IS NOT NULL
                AND public_roster_authorization_changed_at IS NOT NULL)),
    ADD CONSTRAINT ck_athletes_public_authorization_time
        CHECK (public_roster_authorization_changed_at IS NULL
            OR public_roster_authorization_changed_at >= created_at);

ALTER TABLE business_audit_events
    DROP CONSTRAINT ck_business_audit_events_action;

ALTER TABLE business_audit_events
    ADD CONSTRAINT ck_business_audit_events_action
        CHECK (action IN (
            'CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DELETED',
            'TEAM_CREATED', 'TEAM_UPDATED', 'TEAM_DELETED',
            'ATHLETE_CREATED', 'ATHLETE_UPDATED', 'ATHLETE_DELETED',
            'ROSTER_MEMBERSHIP_ADDED', 'ROSTER_MEMBERSHIP_UPDATED',
            'ROSTER_MEMBERSHIP_REMOVED', 'ROSTER_MEMBERSHIP_TRANSFERRED',
            'PUBLIC_ROSTER_AUTHORIZATION_GRANTED',
            'PUBLIC_ROSTER_AUTHORIZATION_REVOKED'
        ));
