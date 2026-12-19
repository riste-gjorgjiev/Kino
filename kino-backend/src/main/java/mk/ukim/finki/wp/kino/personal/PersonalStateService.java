package mk.ukim.finki.wp.kino.personal;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.user.entity.*;
import mk.ukim.finki.wp.kino.user.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;

@Service
public class PersonalStateService {
    private final WatchlistItemRepository watchlistRepository;
    private final FavoriteItemRepository favoriteRepository;
    private final RatingRepository ratingRepository;
    private final WatchedItemRepository watchedRepository;
    private final ReviewRepository reviewRepository;

    public PersonalStateService(WatchlistItemRepository watchlistRepository,
                                FavoriteItemRepository favoriteRepository,
                                RatingRepository ratingRepository,
                                WatchedItemRepository watchedRepository,
                                ReviewRepository reviewRepository) {
        this.watchlistRepository = watchlistRepository;
        this.favoriteRepository = favoriteRepository;
        this.ratingRepository = ratingRepository;
        this.watchedRepository = watchedRepository;
        this.reviewRepository = reviewRepository;
    }

    @Transactional(readOnly = true)
    public PersonalStateDto get(Long userId, MediaTarget target) {
        if (userId == null) return null;
        boolean inWatchlist = watchlistRepository.existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
        boolean favorite = favoriteRepository.existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
        Integer rating = ratingRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                        userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber())
                .map(Rating::getScore).orElse(null);
        boolean watched = watchedRepository.existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
        long logCount = reviewRepository.countByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
        return new PersonalStateDto(inWatchlist, favorite, rating, watched, logCount);
    }

    /** Batch state for every episode in one season; five queries total rather than five per episode. */
    @Transactional(readOnly = true)
    public Map<Integer, PersonalStateDto> forSeason(Long userId, long tvId, int seasonNumber,
                                                     Collection<Integer> episodeNumbers) {
        Map<Integer, PersonalStateDto> states = new HashMap<>();
        if (userId == null) return states;
        for (Integer episode : episodeNumbers) {
            if (episode != null) states.put(episode, new PersonalStateDto(false, false, null, false, 0));
        }
        watchlistRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
                        userId, MediaItemType.EPISODE, tvId, seasonNumber)
                .forEach(item -> state(states, item.getEpisodeNumber()).setInWatchlist(true));
        favoriteRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
                        userId, MediaItemType.EPISODE, tvId, seasonNumber)
                .forEach(item -> state(states, item.getEpisodeNumber()).setFavorite(true));
        ratingRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
                        userId, MediaItemType.EPISODE, tvId, seasonNumber)
                .forEach(item -> state(states, item.getEpisodeNumber()).setRating(item.getScore()));
        watchedRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
                        userId, MediaItemType.EPISODE, tvId, seasonNumber)
                .forEach(item -> state(states, item.getEpisodeNumber()).setWatched(true));
        reviewRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumber(
                        userId, MediaItemType.EPISODE, tvId, seasonNumber)
                .forEach(item -> {
                    PersonalStateDto state = state(states, item.getEpisodeNumber());
                    state.setLogCount(state.getLogCount() + 1);
                });
        return states;
    }

    private static PersonalStateDto state(Map<Integer, PersonalStateDto> states, Integer episode) {
        return states.computeIfAbsent(episode,
                ignored -> new PersonalStateDto(false, false, null, false, 0));
    }
}
