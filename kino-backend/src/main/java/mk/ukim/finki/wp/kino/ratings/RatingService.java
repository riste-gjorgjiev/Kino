package mk.ukim.finki.wp.kino.ratings;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.media.UserMediaWriteService;
import mk.ukim.finki.wp.kino.ratings.dto.RateItemRequest;
import mk.ukim.finki.wp.kino.ratings.dto.RatingEntryDto;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Optional;

@Service
public class RatingService {
    static final int PAGE_SIZE = 20;

    private final RatingRepository repository;
    private final UserRepository userRepository;
    private final MediaSnapshotService snapshotService;

    /* Optional only to preserve the original isolated unit-test constructor. */
    @Autowired(required = false)
    private UserMediaWriteService writes;
    @Autowired(required = false)
    private Clock clock;

    public RatingService(RatingRepository repository, UserRepository userRepository,
                         MediaSnapshotService snapshotService) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.snapshotService = snapshotService;
    }

    @Transactional
    public SaveResult rate(Long userId, RateItemRequest request) {
        MediaTarget target = MediaTarget.of(request.mediaType(), request.tmdbId(),
                request.seasonNumber(), request.episodeNumber());
        MediaSnapshotDto snapshot = snapshotService.resolve(target.type(), target.tmdbId(),
                target.seasonNumber(), target.episodeNumber());
        Optional<Rating> existing = repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());

        SaveResult result;
        if (existing.isPresent()) {
            Rating rating = existing.get();
            rating.setScore(request.score());
            rating.applySnapshot(snapshot);
            result = new SaveResult(repository.save(rating), false);
        } else {
            Rating rating = new Rating();
            rating.setUser(userRepository.getReferenceById(userId));
            rating.setItemType(target.type());
            rating.setTmdbId(target.tmdbId());
            rating.setParentTmdbId(target.parentTmdbId());
            rating.setSeasonNumber(target.seasonNumber());
            rating.setEpisodeNumber(target.episodeNumber());
            rating.setScore(request.score());
            rating.applySnapshot(snapshot);
            result = new SaveResult(repository.saveAndFlush(rating), true);
        }

        if (writes != null) {
            writes.markWatched(userId, target, snapshot,
                    LocalDate.now(clock == null ? Clock.systemUTC() : clock), true, false);
        }
        return result;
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
                        userId, type, tmdbId, null, null).map(Rating::getScore).orElse(null);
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
        return new PagedResponseDto<>(pageable.getPageNumber() + 1, items.getTotalPages(),
                items.getContent().stream().map(RatingService::toDto).toList(),
                Math.toIntExact(items.getTotalElements()));
    }

    public static RatingEntryDto toDto(Rating rating) {
        boolean episode = rating.getItemType() == MediaItemType.EPISODE;
        return new RatingEntryDto(rating.getId(), rating.getItemType(),
                rating.getItemType() == MediaItemType.MOVIE ? MediaType.MOVIE : MediaType.TV,
                rating.getTmdbId(), rating.getTitle(), rating.getSubtitle(), rating.getPosterUrl(),
                rating.getReleaseDate() == null ? null : rating.getReleaseDate().toString(),
                rating.getVoteAverage(), rating.getScore(),
                rating.getUpdatedAt() == null ? Instant.now() : rating.getUpdatedAt(),
                episode ? rating.getParentTmdbId() : rating.getTmdbId(),
                rating.getSeasonNumber(), rating.getEpisodeNumber());
    }

    public record SaveResult(Rating rating, boolean created) {
        public RatingEntryDto dto() {
            return toDto(rating);
        }
    }
}
