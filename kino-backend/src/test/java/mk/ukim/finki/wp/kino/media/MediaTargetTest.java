package mk.ukim.finki.wp.kino.media;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class MediaTargetTest {

    @Test
    void aMovieKeepsNullSeasonAndEpisode() {
        MediaTarget target = MediaTarget.of(MediaItemType.MOVIE, 550L, null, null);
        assertEquals(MediaItemType.MOVIE, target.type());
        assertNull(target.seasonNumber());
        assertNull(target.parentTmdbId());
        assertFalse(target.isEpisode());
    }

    @Test
    void anEpisodeKeepsItsNumbersAndParentShow() {
        MediaTarget target = MediaTarget.of(MediaItemType.EPISODE, 1396L, 1, 2);
        assertTrue(target.isEpisode());
        assertEquals(1, target.seasonNumber());
        assertEquals(2, target.episodeNumber());
        assertEquals(1396L, target.parentTmdbId());
    }

    @Test
    void aNonEpisodeCarryingSeasonNumbersIsRejected() {
        assertThrows(ConflictException.class, () -> MediaTarget.of(MediaItemType.TV, 1396L, 1, 2));
        assertThrows(ConflictException.class, () -> MediaTarget.of(MediaItemType.MOVIE, 550L, null, 3));
    }

    @Test
    void anEpisodeWithoutNumbersIsRejected() {
        assertThrows(ConflictException.class, () -> MediaTarget.of(MediaItemType.EPISODE, 1396L, null, 2));
        assertThrows(ConflictException.class, () -> MediaTarget.of(MediaItemType.EPISODE, 1396L, 1, null));
    }

    @Test
    void outOfRangeEpisodeNumbersAreRejected() {
        assertThrows(ConflictException.class, () -> MediaTarget.of(MediaItemType.EPISODE, 1396L, -1, 1));
        assertThrows(ConflictException.class, () -> MediaTarget.of(MediaItemType.EPISODE, 1396L, 1, 0));
    }
}
