package mk.ukim.finki.wp.kino.media;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.exception.ConflictException;

/**
 * A validated (type, id, season, episode) triple, shared by every user-owned feature
 * (watchlist, favorites, ratings, reviews).
 *
 * <p>Movies and TV shows must not carry season/episode numbers; episodes must carry
 * both, with season ≥ 0 and episode ≥ 1. Anything else is a 409, matching the
 * database CHECK constraints.</p>
 */
public record MediaTarget(MediaItemType type, long tmdbId, Integer seasonNumber, Integer episodeNumber) {

    public static MediaTarget of(MediaItemType type, long tmdbId, Integer seasonNumber, Integer episodeNumber) {
        if (type == null) {
            throw new ConflictException("mediaType is required");
        }
        boolean episode = type == MediaItemType.EPISODE;
        if (!episode && (seasonNumber != null || episodeNumber != null)) {
            throw new ConflictException("seasonNumber and episodeNumber are only valid for EPISODE items");
        }
        if (episode) {
            if (seasonNumber == null) {
                throw new ConflictException("seasonNumber is required for EPISODE items");
            }
            if (episodeNumber == null) {
                throw new ConflictException("episodeNumber is required for EPISODE items");
            }
            if (seasonNumber < 0) {
                throw new ConflictException("seasonNumber must be at least 0");
            }
            if (episodeNumber < 1) {
                throw new ConflictException("episodeNumber must be at least 1");
            }
        }
        return new MediaTarget(type, tmdbId, episode ? seasonNumber : null, episode ? episodeNumber : null);
    }

    public boolean isEpisode() {
        return type == MediaItemType.EPISODE;
    }

    /** The show id for an episode (the id its row is stored under). */
    public Long parentTmdbId() {
        return isEpisode() ? tmdbId : null;
    }
}
