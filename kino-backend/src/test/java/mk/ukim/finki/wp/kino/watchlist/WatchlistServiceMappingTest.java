package mk.ukim.finki.wp.kino.watchlist;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.watchlist.dto.WatchlistEntryDto;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class WatchlistServiceMappingTest {

    @Test
    void dtoCarriesDetailLinkForTvShow() {
        WatchlistItem item = new WatchlistItem();
        item.setId(3L);
        item.setItemType(MediaItemType.TV);
        item.setTmdbId(1396L);
        item.setTitle("Breaking Bad");
        item.setCreatedAt(Instant.parse("2026-12-01T10:00:00Z"));

        WatchlistEntryDto dto = WatchlistService.toDto(item);

        assertEquals(MediaType.TV, dto.getMediaType());
        assertEquals(1396L, dto.getDetailId());
        assertNull(dto.getSeasonNumber());
        assertEquals(Instant.parse("2026-12-01T10:00:00Z"), dto.getAddedAt());
    }

    @Test
    void dtoForEpisodePointsAtTheShow() {
        WatchlistItem item = new WatchlistItem();
        item.setId(4L);
        item.setItemType(MediaItemType.EPISODE);
        item.setTmdbId(1396L);
        item.setParentTmdbId(1396L);
        item.setSeasonNumber(2);
        item.setEpisodeNumber(7);
        item.setTitle("Breaking Bad — Negro y Azul");
        item.setSubtitle("S2E7");

        WatchlistEntryDto dto = WatchlistService.toDto(item);

        assertEquals(MediaType.TV, dto.getMediaType());
        assertEquals(1396L, dto.getDetailId());
        assertEquals(2, dto.getSeasonNumber());
        assertEquals(7, dto.getEpisodeNumber());
        assertNotNull(dto.getAddedAt());
    }

    @Test
    void dtoForMovieUsesMovieMediaType() {
        WatchlistItem item = new WatchlistItem();
        item.setId(1L);
        item.setItemType(MediaItemType.MOVIE);
        item.setTmdbId(550L);
        item.setTitle("Fight Club");

        assertEquals(MediaType.MOVIE, WatchlistService.toDto(item).getMediaType());
    }
}
