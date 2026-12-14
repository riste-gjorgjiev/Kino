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
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

@Service
public class MediaSnapshotService {

    private final TmdbClient tmdbClient;
    private final ImageUrlBuilder imageUrlBuilder;

    public MediaSnapshotService(TmdbClient tmdbClient, ImageUrlBuilder imageUrlBuilder) {
        this.tmdbClient = tmdbClient;
        this.imageUrlBuilder = imageUrlBuilder;
    }

    /**
     * One TMDB-backed snapshot per title. Cached because a save and the details
     * page otherwise fetch the same payload twice; re-saving a title also refreshes
     * the snapshot rather than trusting the cache forever (10-minute TTL).
     */
    @Cacheable(cacheNames = "mediaSnapshots", key = "#itemType + ':' + #tmdbId + ':' + #seasonNumber + ':' + #episodeNumber")
    public MediaSnapshotDto resolve(MediaItemType itemType, long tmdbId, Integer seasonNumber, Integer episodeNumber) {
        return switch (itemType) {
            case MOVIE -> movieSnapshot(tmdbId);
            case TV -> tvSnapshot(tmdbId);
            case EPISODE -> episodeSnapshot(tmdbId, seasonNumber, episodeNumber);
        };
    }

    private MediaSnapshotDto movieSnapshot(long tmdbId) {
        TmdbMovieDetailsDto movie = tmdbClient.getMovieDetails(tmdbId);
        if (movie == null) {
            throw new NotFoundException("Movie " + tmdbId + " was not found");
        }
        return new MediaSnapshotDto(
                blankToNull(movie.getTitle()) == null ? "Unknown title" : movie.getTitle(),
                null,
                imageUrlBuilder.build(movie.getPosterPath()),
                blankToNull(movie.getReleaseDate()),
                movie.getVoteAverage()
        );
    }

    private MediaSnapshotDto tvSnapshot(long tmdbId) {
        TmdbTvDetailsDto tv = tmdbClient.getTvDetails(tmdbId);
        if (tv == null) {
            throw new NotFoundException("TV show " + tmdbId + " was not found");
        }
        return new MediaSnapshotDto(
                blankToNull(tv.getName()) == null ? "Unknown title" : tv.getName(),
                null,
                imageUrlBuilder.build(tv.getPosterPath()),
                blankToNull(tv.getFirstAirDate()),
                tv.getVoteAverage()
        );
    }

    private MediaSnapshotDto episodeSnapshot(long tmdbId, Integer seasonNumber, Integer episodeNumber) {
        TmdbTvDetailsDto tv = tmdbClient.getTvDetails(tmdbId);
        TmdbSeasonDetailsDto season = tmdbClient.getTvSeasonDetails(tmdbId, seasonNumber);
        TmdbEpisodeDto episode = season == null || season.getEpisodes() == null
                ? null
                : season.getEpisodes().stream()
                        .filter(e -> e.getEpisodeNumber() != null && e.getEpisodeNumber().equals(episodeNumber))
                        .findFirst()
                        .orElse(null);

        if (episode == null) {
            throw new NotFoundException("Episode S" + seasonNumber + "E" + episodeNumber + " was not found");
        }

        String showName = tv == null ? "Show " + tmdbId : blankToNull(tv.getName());
        String episodeName = blankToNull(episode.getName());
        String title = showName == null
                ? (episodeName == null ? "Unknown episode" : episodeName)
                : (episodeName == null ? showName : showName + " — " + episodeName);

        String posterUrl = imageUrlBuilder.build(episode.getStillPath());
        if (posterUrl == null && tv != null) {
            posterUrl = imageUrlBuilder.build(tv.getPosterPath());
        }

        String airDate = blankToNull(episode.getAirDate());
        if (airDate == null && season != null) {
            airDate = blankToNull(season.getAirDate());
        }

        return new MediaSnapshotDto(
                title,
                "S" + seasonNumber + "E" + episodeNumber,
                posterUrl,
                airDate,
                episode.getVoteAverage()
        );
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
