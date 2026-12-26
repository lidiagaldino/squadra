ALTER TABLE teams
    ADD CONSTRAINT uq_teams_championship_category_id
        UNIQUE (championship_id, category_id, id);

CREATE TABLE team_roster_memberships (
    id UUID PRIMARY KEY,
    championship_id UUID NOT NULL,
    category_id UUID NOT NULL,
    team_id UUID NOT NULL,
    athlete_id UUID NOT NULL,
    shirt_number INTEGER,
    associated_at TIMESTAMPTZ NOT NULL,
    removed_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_roster_memberships_athlete_championship
        FOREIGN KEY (championship_id, athlete_id)
        REFERENCES athletes (championship_id, id) ON DELETE RESTRICT,
    CONSTRAINT fk_roster_memberships_team_category_championship
        FOREIGN KEY (championship_id, category_id, team_id)
        REFERENCES teams (championship_id, category_id, id) ON DELETE RESTRICT,
    CONSTRAINT ck_roster_memberships_shirt_number
        CHECK (shirt_number IS NULL OR shirt_number BETWEEN 0 AND 99),
    CONSTRAINT ck_roster_memberships_period
        CHECK (removed_at IS NULL OR removed_at >= associated_at),
    CONSTRAINT ck_roster_memberships_version_nonnegative CHECK (version >= 0)
);

CREATE UNIQUE INDEX uq_roster_active_athlete_category
    ON team_roster_memberships (championship_id, athlete_id, category_id)
    WHERE removed_at IS NULL;

CREATE UNIQUE INDEX uq_roster_active_team_shirt_number
    ON team_roster_memberships (team_id, shirt_number)
    WHERE removed_at IS NULL AND shirt_number IS NOT NULL;

CREATE INDEX ix_roster_active_team
    ON team_roster_memberships (championship_id, category_id, team_id, athlete_id)
    WHERE removed_at IS NULL;

CREATE INDEX ix_roster_athlete_history
    ON team_roster_memberships (championship_id, athlete_id, category_id, associated_at, id);

CREATE INDEX ix_roster_team_history
    ON team_roster_memberships (championship_id, category_id, team_id, associated_at, id);

ALTER TABLE business_audit_events
    DROP CONSTRAINT ck_business_audit_events_resource_type,
    DROP CONSTRAINT ck_business_audit_events_action;

ALTER TABLE business_audit_events
    ADD CONSTRAINT ck_business_audit_events_resource_type
        CHECK (resource_type IN ('CATEGORY', 'TEAM', 'ATHLETE', 'ROSTER_MEMBERSHIP')),
    ADD CONSTRAINT ck_business_audit_events_action
        CHECK (action IN (
            'CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DELETED',
            'TEAM_CREATED', 'TEAM_UPDATED', 'TEAM_DELETED',
            'ATHLETE_CREATED', 'ATHLETE_UPDATED', 'ATHLETE_DELETED',
            'ROSTER_MEMBERSHIP_ADDED', 'ROSTER_MEMBERSHIP_UPDATED',
            'ROSTER_MEMBERSHIP_REMOVED', 'ROSTER_MEMBERSHIP_TRANSFERRED'
        ));
