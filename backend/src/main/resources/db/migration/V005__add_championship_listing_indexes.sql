CREATE INDEX idx_championship_members_user_championship
    ON championship_members (user_id, championship_id);

CREATE INDEX idx_championships_created_id_desc
    ON championships (created_at DESC, id DESC);
