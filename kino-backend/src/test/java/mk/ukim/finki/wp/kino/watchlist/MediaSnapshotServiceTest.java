package mk.ukim.finki.wp.kino.watchlist;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbMovieDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbSeasonDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.TmdbTvDetailsDto;
import mk.ukim.finki.wp.kino.dto.tmdb.details.misc.TmdbEpisodeDto;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.tmdb.TmdbClient;
import mk.ukim.finki.wp.kino.util.ImageUrlBuilder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MediaSnapshotServiceTest {

    @Mock
    private TmdbClient tmdbClient;

    private MediaSnapshotService service;

    @BeforeEach
    void setUp() {
        service = new MediaSnapshotService(tmdbClient, new ImageUrlBuilder("https://img/w500"));
    }

    @Test
    void movieSnapshotMapsTitlePosterDateAndRating() {
        TmdbMovieDetailsDto movie = new TmdbMovieDetailsDto();
        movie.setTitle("Fight Club");
        movie.setPosterPath("/p.jpg");
        movie.setReleaseDate("1999-10-15");
        movie.setVoteAverage(8.4);
        when(tmdbClient.getMovieDetails(550L)).thenReturn(movie);

        MediaSnapshotDto snapshot = service.resolve(MediaItemType.MOVIE, 550L, null, null);

        assertEquals("Fight Club", snapshot.getTitle());
        assertEquals("https://img/w500/p.jpg", snapshot.getPosterUrl());
        assertEquals("1999-10-15", snapshot.getReleaseDate());
        assertEquals(8.4, snapshot.getRating());
        assertNull(snapshot.getSubtitle());
    }

    @Test
    void missingMovieThrowsNotFound() {
        when(tmdbClient.getMovieDetails(1L)).thenReturn(null);

        assertThrows(NotFoundException.class, () -> service.resolve(MediaItemType.MOVIE, 1L, null, null));
    }

    @Test
    void tvSnapshotMapsNameAndFirstAirDate() {
        TmdbTvDetailsDto tv = new TmdbTvDetailsDto();
        tv.setName("Breaking Bad");
        tv.setPosterPath("/tv.jpg");
        tv.setFirstAirDate("2008-01-20");
        tv.setVoteAverage(8.9);
        when(tmdbClient.getTvDetails(1396L)).thenReturn(tv);

        MediaSnapshotDto snapshot = service.resolve(MediaItemType.TV, 1396L, null, null);

        assertEquals("Breaking Bad", snapshot.getTitle());
        assertEquals("2008-01-20", snapshot.getReleaseDate());
    }

    @Test
    void episodeSnapshotCombinesShowAndEpisodeNames() {
        TmdbTvDetailsDto tv = new TmdbTvDetailsDto();
        tv.setName("Breaking Bad");
        tv.setPosterPath("/tv.jpg");
        when(tmdbClient.getTvDetails(1396L)).thenReturn(tv);

        TmdbSeasonDetailsDto season = new TmdbSeasonDetailsDto();
        season.setEpisodes(List.of(episode(1, "Pilot", "/still.jpg", "2008-01-20"), episode(2, "Cat's in the Bag...", null, "2008-01-27")));
        when(tmdbClient.getTvSeasonDetails(1396L, 1)).thenReturn(season);

        MediaSnapshotDto snapshot = service.resolve(MediaItemType.EPISODE, 1396L, 1, 2);

        assertEquals("Breaking Bad — Cat's in the Bag...", snapshot.getTitle());
        assertEquals("S1E2", snapshot.getSubtitle());
        // No episode still: falls back to the show poster.
        assertEquals("https://img/w500/tv.jpg", snapshot.getPosterUrl());
        assertEquals("2008-01-27", snapshot.getReleaseDate());
    }

    @Test
    void episodeSnapshotPrefersStillAndFallsBackToShowName() {
        TmdbTvDetailsDto tv = new TmdbTvDetailsDto();
        tv.setName("Show");
        when(tmdbClient.getTvDetails(9L)).thenReturn(tv);

        TmdbSeasonDetailsDto season = new TmdbSeasonDetailsDto();
        season.setEpisodes(List.of(episode(1, null, "/still.jpg", null)));
        when(tmdbClient.getTvSeasonDetails(9L, 1)).thenReturn(season);

        MediaSnapshotDto snapshot = service.resolve(MediaItemType.EPISODE, 9L, 1, 1);

        assertEquals("Show", snapshot.getTitle());
        assertEquals("https://img/w500/still.jpg", snapshot.getPosterUrl());
    }

    @Test
    void unknownEpisodeThrowsNotFound() {
        when(tmdbClient.getTvDetails(9L)).thenReturn(new TmdbTvDetailsDto());
        TmdbSeasonDetailsDto season = new TmdbSeasonDetailsDto();
        season.setEpisodes(List.of(episode(1, "Only", null, null)));
        when(tmdbClient.getTvSeasonDetails(9L, 1)).thenReturn(season);

        assertThrows(NotFoundException.class, () -> service.resolve(MediaItemType.EPISODE, 9L, 1, 5));
    }

    @Test
    void nullSeasonThrowsNotFound() {
        when(tmdbClient.getTvDetails(9L)).thenReturn(new TmdbTvDetailsDto());
        when(tmdbClient.getTvSeasonDetails(9L, 1)).thenReturn(null);

        assertThrows(NotFoundException.class, () -> service.resolve(MediaItemType.EPISODE, 9L, 1, 1));
    }

    private static TmdbEpisodeDto episode(int number, String name, String stillPath, String airDate) {
        TmdbEpisodeDto episode = new TmdbEpisodeDto();
        episode.setEpisodeNumber(number);
        episode.setName(name);
        episode.setStillPath(stillPath);
        episode.setAirDate(airDate);
        episode.setVoteAverage(8.0);
        return episode;
    }
}
