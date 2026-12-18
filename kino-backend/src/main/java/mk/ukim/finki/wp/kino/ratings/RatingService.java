package mk.ukim.finki.wp.kino.ratings;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.ratings.dto.RateItemRequest;
import mk.ukim.finki.wp.kino.ratings.dto.RatingEntryDto;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

/**
 * One 1–10 score per user and title (TMDB's scale, so the UI can show 5 half-stars).
 * Rating again replaces the score rather than failing, which is what users expect
 * when they change their mind.
 */
@Service
public class RatingService {

    static final int PAGE_SIZE = 20;

    private final RatingRepository repository;
    private final UserRepository userRepository;
    private final MediaSnapshotService snapshotService;

    public RatingService(RatingRepository repository,
                         UserRepository userRepository,
                         MediaSnapshotService snapshotService) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.snapshotService = snapshotService;
    }

    /** Upsert: returns the row and whether it was newly created. */
    @Transactional
    public SaveResult rate(Long userId, RateItemRequest request) {
        MediaItemType type = request.mediaType();
        Integer season = type == MediaItemType.EPISODE ? require(request.seasonNumber(), "seasonNumber") : null;
        Integer episode = type == MediaItemType.EPISODE ? require(request.episodeNumber(), "episodeNumber") : null;
        if (type != MediaItemType.EPISODE && (request.seasonNumber() != null || request.episodeNumber() != null)) {
            throw new ConflictException("seasonNumber and episodeNumber are only valid for EPISODE items");
        }
        if (type == MediaItemType.EPISODE && season < 0) {
            throw new ConflictException("seasonNumber must be at least 0");
        }
        if (type == MediaItemType.EPISODE && episode < 1) {
            throw new ConflictException("episodeNumber must be at least 1");
        }

        Optional<Rating> existing = repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, type, request.tmdbId(), season, episode);

        if (existing.isPresent()) {
            Rating rating = existing.get();
            rating.setScore(request.score());
            // Re-rate also refreshes the snapshot, like re-saving on the watchlist.
            rating.applySnapshot(snapshotService.resolve(type, request.tmdbId(), season, episode));
            return new SaveResult(repository.save(rating), false);
        }

        MediaSnapshotDto snapshot = snapshotService.resolve(type, request.tmdbId(), season, episode);
        Rating rating = new Rating();
        rating.setUser(userRepository.getReferenceById(userId));
        rating.setItemType(type);
        rating.setTmdbId(request.tmdbId());
        rating.setParentTmdbId(type == MediaItemType.EPISODE ? request.tmdbId() : null);
        rating.setSeasonNumber(season);
        rating.setEpisodeNumber(episode);
        rating.setScore(request.score());
        rating.applySnapshot(snapshot);

        try {
            return new SaveResult(repository.saveAndFlush(rating), true);
        } catch (DataIntegrityViolationException e) {
            // Lost a race with a first rating: the winner's row is updated instead.
            Rating winner = repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                            userId, type, request.tmdbId(), season, episode)
                    .orElseThrow(() -> e);
            winner.setScore(request.score());
            return new SaveResult(repository.save(winner), false);
        }
    }

    @Transactional
    public void clear(Long userId, Long ratingId) {
        if (repository.deleteByIdAndUserId(ratingId, userId) == 0) {
            throw new NotFoundException("Rating " + ratingId + " was not found");
        }
    }

    @Transactional(readOnly = true)
    public Integer findScore(Long userId, MediaItemType type, long tmdbId) {
        return repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                        userId, type, tmdbId, null, null)
                .map(Rating::getScore)
                .orElse(null);
    }


    @Transactional(readOnly = true)
    public long count(Long userId) {
        return repository.countByUserId(userId);
    }

    @Transactional(readOnly = true)
    public PagedResponseDto<RatingEntryDto> list(Long userId, int page, MediaItemType itemType) {
        Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, PAGE_SIZE,
                Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id")));
        Page<Rating> items = itemType == null
                ? repository.findByUserId(userId, pageable)
                : repository.findByUserIdAndItemType(userId, itemType, pageable);
        return new PagedResponseDto<>(
                pageable.getPageNumber() + 1,
                items.getTotalPages(),
                items.getContent().stream().map(RatingService::toDto).toList(),
                Math.toIntExact(items.getTotalElements())
        );
    }

    public static RatingEntryDto toDto(Rating rating) {
        boolean episode = rating.getItemType() == MediaItemType.EPISODE;
        return new RatingEntryDto(
                rating.getId(),
                rating.getItemType(),
                rating.getItemType() == MediaItemType.MOVIE ? MediaType.MOVIE : MediaType.TV,
                rating.getTmdbId(),
                rating.getTitle(),
                rating.getSubtitle(),
                rating.getPosterUrl(),
                rating.getReleaseDate() == null ? null : rating.getReleaseDate().toString(),
                rating.getVoteAverage(),
                rating.getScore(),
                rating.getUpdatedAt() == null ? Instant.now() : rating.getUpdatedAt(),
                episode ? rating.getParentTmdbId() : rating.getTmdbId(),
                rating.getSeasonNumber(),
                rating.getEpisodeNumber()
        );
    }

    private static Integer require(Integer value, String name) {
        if (value == null) {
            throw new ConflictException(name + " is required for EPISODE items");
        }
        return value;
    }

    public record SaveResult(Rating rating, boolean created) {

        public RatingEntryDto dto() {
            return toDto(rating);
        }
    }
}
