-- Profile pins are slots onto existing MOVIE/TV likes. The favorite FK keeps the
-- pin and its source like in sync, including when a like is removed directly in SQL.
CREATE TABLE profile_pinned_favorites (
    user_id         BIGINT       NOT NULL,
    slot_position   INT          NOT NULL,
    favorite_item_id BIGINT      NOT NULL,
    item_type       VARCHAR(10)  NOT NULL,
    tmdb_id         BIGINT       NOT NULL,
    title           VARCHAR(1000) NOT NULL,
    subtitle        VARCHAR(1000),
    poster_url      VARCHAR(1000),
    release_date    DATE,
    CONSTRAINT pk_profile_pinned_favorites PRIMARY KEY (user_id, slot_position),
    CONSTRAINT uk_profile_pinned_favorites_target UNIQUE (user_id, item_type, tmdb_id),
    CONSTRAINT uk_profile_pinned_favorites_favorite UNIQUE (favorite_item_id),
    CONSTRAINT fk_profile_pinned_favorites_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_profile_pinned_favorites_favorite
        FOREIGN KEY (favorite_item_id) REFERENCES favorite_items (id) ON DELETE CASCADE,
    CONSTRAINT ck_profile_pinned_favorites_slot CHECK (slot_position BETWEEN 1 AND 4),
    CONSTRAINT ck_profile_pinned_favorites_type CHECK (item_type IN ('MOVIE', 'TV'))
);

CREATE INDEX idx_profile_pinned_favorites_user
    ON profile_pinned_favorites (user_id, slot_position);

-- Review-owned display snapshots make historical diary/public cards independent of
-- current list membership and avoid per-card TMDB requests.
ALTER TABLE reviews ADD COLUMN title VARCHAR(1000);
ALTER TABLE reviews ADD COLUMN subtitle VARCHAR(1000);
ALTER TABLE reviews ADD COLUMN poster_url VARCHAR(1000);
ALTER TABLE reviews ADD COLUMN release_date DATE;
ALTER TABLE reviews ADD COLUMN vote_average DOUBLE PRECISION;

-- Backfill only from the exact full target. IS NOT DISTINCT FROM is intentional:
-- movie/TV NULL season and episode keys must not match an episode or another season.
-- Source priority is watched_items, ratings, favorite_items, watchlist_items; within
-- each source the most recently updated/created row wins, with id as a stable tie-break.
WITH backfill AS (
    SELECT v.id,
           COALESCE(w.title, r.title, f.title, l.title) AS title,
           COALESCE(w.subtitle, r.subtitle, f.subtitle, l.subtitle) AS subtitle,
           COALESCE(w.poster_url, r.poster_url, f.poster_url, l.poster_url) AS poster_url,
           COALESCE(w.release_date, r.release_date, f.release_date, l.release_date) AS release_date,
           COALESCE(w.vote_average, r.vote_average, f.vote_average, l.vote_average) AS vote_average
    FROM reviews v
    LEFT JOIN LATERAL (
        SELECT w.title, w.subtitle, w.poster_url, w.release_date, w.vote_average
        FROM watched_items w
        WHERE w.user_id = v.user_id AND w.item_type = v.item_type AND w.tmdb_id = v.tmdb_id
          AND w.season_number IS NOT DISTINCT FROM v.season_number
          AND w.episode_number IS NOT DISTINCT FROM v.episode_number
        ORDER BY COALESCE(w.updated_at, w.created_at) DESC NULLS LAST, w.id DESC
        LIMIT 1
    ) w ON TRUE
    LEFT JOIN LATERAL (
        SELECT r.title, r.subtitle, r.poster_url, r.release_date, r.vote_average
        FROM ratings r
        WHERE r.user_id = v.user_id AND r.item_type = v.item_type AND r.tmdb_id = v.tmdb_id
          AND r.season_number IS NOT DISTINCT FROM v.season_number
          AND r.episode_number IS NOT DISTINCT FROM v.episode_number
        ORDER BY COALESCE(r.updated_at, r.created_at) DESC NULLS LAST, r.id DESC
        LIMIT 1
    ) r ON TRUE
    LEFT JOIN LATERAL (
        SELECT f.title, f.subtitle, f.poster_url, f.release_date, f.vote_average
        FROM favorite_items f
        WHERE f.user_id = v.user_id AND f.item_type = v.item_type AND f.tmdb_id = v.tmdb_id
          AND f.season_number IS NOT DISTINCT FROM v.season_number
          AND f.episode_number IS NOT DISTINCT FROM v.episode_number
        ORDER BY f.created_at DESC NULLS LAST, f.id DESC
        LIMIT 1
    ) f ON TRUE
    LEFT JOIN LATERAL (
        SELECT l.title, l.subtitle, l.poster_url, l.release_date, l.vote_average
        FROM watchlist_items l
        WHERE l.user_id = v.user_id AND l.item_type = v.item_type AND l.tmdb_id = v.tmdb_id
          AND l.season_number IS NOT DISTINCT FROM v.season_number
          AND l.episode_number IS NOT DISTINCT FROM v.episode_number
        ORDER BY l.created_at DESC NULLS LAST, l.id DESC
        LIMIT 1
    ) l ON TRUE
)
UPDATE reviews v
SET title = b.title,
    subtitle = b.subtitle,
    poster_url = b.poster_url,
    release_date = b.release_date,
    vote_average = b.vote_average
FROM backfill b
WHERE v.id = b.id;

-- One global private-diary ordering index for both REVIEW and private WATCH rows.
CREATE INDEX idx_reviews_user_diary_v7
    ON reviews (user_id, watched_on DESC, created_at DESC, id DESC);
