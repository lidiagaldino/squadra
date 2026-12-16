CREATE TABLE championship_members (
    championship_id UUID NOT NULL,
    user_id UUID NOT NULL,
    role VARCHAR(16) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT pk_championship_members PRIMARY KEY (championship_id, user_id),
    CONSTRAINT fk_championship_members_championship
        FOREIGN KEY (championship_id) REFERENCES championships (id) ON DELETE CASCADE,
    CONSTRAINT fk_championship_members_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT ck_championship_members_owner_role CHECK (role = 'OWNER')
);

CREATE UNIQUE INDEX uq_championship_members_one_owner
    ON championship_members (championship_id)
    WHERE role = 'OWNER';
