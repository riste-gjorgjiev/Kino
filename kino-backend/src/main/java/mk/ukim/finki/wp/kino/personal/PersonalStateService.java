package mk.ukim.finki.wp.kino.personal;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaTargetDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.personal.dto.PersonalBatchEntryDto;
import mk.ukim.finki.wp.kino.personal.dto.PersonalBatchResponseDto;
import mk.ukim.finki.wp.kino.user.entity.*;
import mk.ukim.finki.wp.kino.user.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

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

    /**
     * Authoritative state for a deduplicated target batch. Five user-scoped IN queries
     * feed exact in-memory target matching; no snapshots, list endpoints or TMDB calls.
     */
    @Transactional(readOnly = true)
    public PersonalBatchResponseDto batch(Long userId, List<MediaTargetDto> requestedTargets) {
        if (userId == null) {
            throw new BadRequestException("Authenticated viewer is required");
        }
        if (requestedTargets == null || requestedTargets.isEmpty()) {
            throw new BadRequestException("targets must not be empty");
        }
        if (requestedTargets.size() > 50) {
            throw new BadRequestException("targets must contain at most 50 entries");
        }

        Map<MediaTarget, MutableBatch> states = new LinkedHashMap<>();
        Set<Long> tmdbIds = new LinkedHashSet<>();
        for (MediaTargetDto requested : requestedTargets) {
            MediaTarget target = normalize(requested);
            tmdbIds.add(target.tmdbId());
            states.putIfAbsent(target, new MutableBatch(target));
        }

        for (WatchlistItem item : safeRows(watchlistRepository.findByUserIdAndTmdbIdInOrderByIdAsc(userId, tmdbIds))) {
            MutableBatch state = stateForRow(states, item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber());
            if (state != null) {
                state.personal.setInWatchlist(true);
                state.watchlistItemId = item.getId();
            }
        }
        for (FavoriteItem item : safeRows(favoriteRepository.findByUserIdAndTmdbIdInOrderByIdAsc(userId, tmdbIds))) {
            MutableBatch state = stateForRow(states, item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber());
            if (state != null) {
                state.personal.setFavorite(true);
                state.favoriteItemId = item.getId();
            }
        }
        for (Rating item : safeRows(ratingRepository.findByUserIdAndTmdbIdInOrderByIdAsc(userId, tmdbIds))) {
            MutableBatch state = stateForRow(states, item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber());
            if (state != null) {
                state.personal.setRating(item.getScore());
                state.ratingId = item.getId();
            }
        }
        for (WatchedItem item : safeRows(watchedRepository.findByUserIdAndTmdbIdInOrderByIdAsc(userId, tmdbIds))) {
            MutableBatch state = stateForRow(states, item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber());
            if (state != null) {
                state.personal.setWatched(true);
            }
        }
        for (Review item : safeRows(reviewRepository.findDiaryByUserIdAndTmdbIdIn(userId, tmdbIds))) {
            MutableBatch state = stateForRow(states, item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber());
            if (state != null) {
                state.personal.setLogCount(state.personal.getLogCount() + 1);
            }
        }

        List<PersonalBatchEntryDto> items = new ArrayList<>(states.size());
        for (MutableBatch state : states.values()) {
            items.add(state.toDto());
        }
        return new PersonalBatchResponseDto(items);
    }

    /** Batch state for every episode in one season; five queries total rather than five per episode. */
    @Transactional(readOnly = true)
    public Map<Integer, PersonalStateDto> forSeason(Long userId, long tvId, int seasonNumber,
                                                     Collection<Integer> episodeNumbers) {
        Map<Integer, PersonalStateDto> states = new HashMap<>();
        if (userId == null) return states;
        for (Integer episode : episodeNumbers) {
            if (episode != null) states.put(episode, emptyState());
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
        return states.computeIfAbsent(episode, ignored -> emptyState());
    }

    private static PersonalStateDto emptyState() {
        return new PersonalStateDto(false, false, null, false, 0);
    }

    private static MediaTarget normalize(MediaTargetDto requested) {
        if (requested == null || requested.mediaType() == null) {
            throw new BadRequestException("Each target requires mediaType");
        }
        if (requested.tmdbId() == null || requested.tmdbId() <= 0) {
            throw new BadRequestException("Each target requires a positive tmdbId");
        }
        Integer season = requested.seasonNumber();
        Integer episode = requested.episodeNumber();
        if (requested.mediaType() == MediaItemType.EPISODE) {
            if (season == null || episode == null) {
                throw new BadRequestException("EPISODE targets require both seasonNumber and episodeNumber");
            }
            if (season < 0) {
                throw new BadRequestException("EPISODE seasonNumber must be at least 0");
            }
            if (episode < 1) {
                throw new BadRequestException("EPISODE episodeNumber must be at least 1");
            }
        } else if (season != null || episode != null) {
            throw new BadRequestException("seasonNumber and episodeNumber are only valid for EPISODE targets");
        }
        try {
            return MediaTarget.of(requested.mediaType(), requested.tmdbId(), season, episode);
        } catch (ConflictException ex) {
            throw new BadRequestException(ex.getMessage());
        }
    }

    private static MutableBatch stateForRow(Map<MediaTarget, MutableBatch> states,
                                            MediaItemType type, Long tmdbId,
                                            Integer seasonNumber, Integer episodeNumber) {
        if (tmdbId == null) {
            return null;
        }
        return states.get(new MediaTarget(type, tmdbId, seasonNumber, episodeNumber));
    }

    private static <T> List<T> safeRows(List<T> rows) {
        return rows == null ? List.of() : rows;
    }

    private static final class MutableBatch {
        private final MediaTarget target;
        private final PersonalStateDto personal = emptyState();
        private Long watchlistItemId;
        private Long favoriteItemId;
        private Long ratingId;

        private MutableBatch(MediaTarget target) {
            this.target = target;
        }

        private PersonalBatchEntryDto toDto() {
            return new PersonalBatchEntryDto(MediaTargetDto.from(target), personal,
                    watchlistItemId, favoriteItemId, ratingId);
        }
    }
}
