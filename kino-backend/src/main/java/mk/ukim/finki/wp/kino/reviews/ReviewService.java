package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.exception.ForbiddenException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.media.UserMediaWriteService;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewPageDto;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewSummaryDto;
import mk.ukim.finki.wp.kino.reviews.dto.SaveReviewRequest;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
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
import java.util.Objects;

/** Public textual reviews plus the shared append-only diary model. */
@Service
public class ReviewService {
    static final int PAGE_SIZE = 20;

    private final ReviewRepository repository;
    private final UserRepository userRepository;

    /* Optional only to preserve the original isolated unit-test constructor. */
    @Autowired(required = false)
    private UserMediaWriteService writes;
    @Autowired(required = false)
    private MediaSnapshotService snapshotService;
    @Autowired(required = false)
    private Clock clock;

    public ReviewService(ReviewRepository repository, UserRepository userRepository) {
        this.repository = repository;
        this.userRepository = userRepository;
    }

    @Transactional
    public ReviewDto create(Long userId, SaveReviewRequest request) {
        MediaTarget target = MediaTarget.of(request.mediaType(), request.tmdbId(),
                request.seasonNumber(), request.episodeNumber());
        LocalDate watchedOn = request.watchedOn() == null ? today() : request.watchedOn();
        if (watchedOn.isAfter(today())) throw new BadRequestException("watchedOn cannot be in the future");

        if (writes != null && snapshotService != null) {
            MediaSnapshotDto snapshot = snapshotService.resolve(target.type(), target.tmdbId(),
                    target.seasonNumber(), target.episodeNumber());
            writes.markWatched(userId, target, snapshot, watchedOn, true, true);
            if (request.score() != null) {
                writes.upsertRating(userId, target, request.score(), snapshot);
            }
        }

        Review review = new Review();
        review.setUser(userRepository.getReferenceById(userId));
        applyTarget(review, target);
        review.setEntryType(ReviewEntryType.REVIEW);
        applyContent(review, request, watchedOn);
        return toDto(repository.saveAndFlush(review), userId);
    }

    @Transactional
    public ReviewDto update(Long userId, Long reviewId, SaveReviewRequest request) {
        Review review = ownedOrMissing(reviewId, userId);
        MediaTarget target = MediaTarget.of(request.mediaType(), request.tmdbId(),
                request.seasonNumber(), request.episodeNumber());
        if (!sameTarget(review, target)) {
            throw new BadRequestException("A diary entry's media target cannot be changed");
        }
        LocalDate watchedOn = request.watchedOn() == null ? today() : request.watchedOn();
        if (watchedOn.isAfter(today())) throw new BadRequestException("watchedOn cannot be in the future");
        applyContent(review, request, watchedOn);
        return toDto(repository.save(review), userId);
    }

    @Transactional
    public void delete(Long userId, Long reviewId) {
        repository.delete(ownedOrMissing(reviewId, userId));
    }

    @Transactional(readOnly = true)
    public ReviewPageDto listForTitle(Long viewerId, MediaItemType type, long tmdbId, Integer seasonNumber,
                                      Integer episodeNumber, int page) {
        MediaTarget target = MediaTarget.of(type, tmdbId, seasonNumber, episodeNumber);
        Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, PAGE_SIZE,
                Sort.by(Sort.Order.desc("watchedOn"), Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<Review> reviews = repository.findByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber(), pageable);
        long count = repository.countByItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
        Double average = target.isEpisode() ? null : repository.averageScore(target.type(), target.tmdbId());
        return new ReviewPageDto(pageable.getPageNumber() + 1, reviews.getTotalPages(),
                Math.toIntExact(reviews.getTotalElements()),
                reviews.getContent().stream().map(r -> toDto(r, viewerId)).toList(),
                new ReviewSummaryDto(count, average));
    }

    @Transactional(readOnly = true)
    public PagedResponseDto<ReviewDto> listMine(Long userId, int page) {
        Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, PAGE_SIZE,
                Sort.by(Sort.Order.desc("watchedOn"), Sort.Order.desc("id")));
        Page<Review> reviews = repository.findByUserId(userId, pageable);
        return new PagedResponseDto<>(pageable.getPageNumber() + 1, reviews.getTotalPages(),
                reviews.getContent().stream().map(r -> toDto(r, userId)).toList(),
                Math.toIntExact(reviews.getTotalElements()));
    }

    @Transactional(readOnly = true)
    public long count(Long userId) {
        return repository.countByUserId(userId);
    }

    private Review ownedOrMissing(Long reviewId, Long userId) {
        return repository.findByIdAndUserId(reviewId, userId).orElseGet(() -> {
            var existing = repository.findById(reviewId);
            if (existing.isPresent() && existing.get().getEntryType() != ReviewEntryType.REVIEW) {
                throw new NotFoundException("Review " + reviewId + " was not found");
            }
            if (existing.isPresent()) {
                throw new ForbiddenException("Review " + reviewId + " belongs to another user");
            }
            throw new NotFoundException("Review " + reviewId + " was not found");
        });
    }

    private static boolean sameTarget(Review review, MediaTarget target) {
        return Objects.equals(review.getItemType(), target.type())
                && Objects.equals(review.getTmdbId(), target.tmdbId())
                && Objects.equals(review.getSeasonNumber(), target.seasonNumber())
                && Objects.equals(review.getEpisodeNumber(), target.episodeNumber());
    }

    private static void applyTarget(Review review, MediaTarget target) {
        review.setItemType(target.type());
        review.setTmdbId(target.tmdbId());
        review.setParentTmdbId(target.parentTmdbId());
        review.setSeasonNumber(target.seasonNumber());
        review.setEpisodeNumber(target.episodeNumber());
    }

    private static void applyContent(Review review, SaveReviewRequest request, LocalDate watchedOn) {
        review.setBody(request.body().trim());
        review.setScore(request.score());
        review.setWatchedOn(watchedOn);
        review.setRewatch(request.rewatch());
        review.setEntryType(ReviewEntryType.REVIEW);
    }

    private LocalDate today() {
        return LocalDate.now(clock == null ? Clock.systemUTC() : clock);
    }

    public static ReviewDto toDto(Review review, Long viewerId) {
        boolean episode = review.getItemType() == MediaItemType.EPISODE;
        String name = review.getUser() == null ? "Unknown" : review.getUser().getDisplayName();
        ReviewDto dto = new ReviewDto(
                review.getId(), review.getItemType(),
                review.getItemType() == MediaItemType.MOVIE ? MediaType.MOVIE : MediaType.TV,
                review.getTmdbId(), review.getUser() == null ? null : review.getUser().getId(), name,
                review.getBody(), review.getScore(), review.getWatchedOn(), review.isRewatch(),
                review.getCreatedAt() == null ? Instant.now() : review.getCreatedAt(),
                review.getUpdatedAt() == null ? Instant.now() : review.getUpdatedAt(),
                viewerId != null && review.getUser() != null && viewerId.equals(review.getUser().getId()),
                episode ? review.getParentTmdbId() : review.getTmdbId(),
                review.getSeasonNumber(), review.getEpisodeNumber());
        dto.setEntryType(review.getEntryType());
        return dto;
    }
}
