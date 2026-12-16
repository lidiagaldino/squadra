CREATE TABLE championships (
    id UUID PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(2000),
    start_date DATE,
    end_date DATE,
    location VARCHAR(255),
    time_zone VARCHAR(100) NOT NULL DEFAULT 'America/Sao_Paulo',
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_championship_name_nonblank CHECK (btrim(name) <> ''),
    CONSTRAINT ck_championship_date_pair CHECK (
        (start_date IS NULL AND end_date IS NULL)
        OR (start_date IS NOT NULL AND end_date IS NOT NULL)
    ),
    CONSTRAINT ck_championship_date_order CHECK (
        start_date IS NULL OR end_date >= start_date
    ),
    CONSTRAINT ck_championship_status_draft CHECK (status = 'DRAFT'),
    CONSTRAINT ck_championship_private CHECK (is_published = FALSE)
);
