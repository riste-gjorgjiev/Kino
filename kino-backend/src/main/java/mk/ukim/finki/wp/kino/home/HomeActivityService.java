package mk.ukim.finki.wp.kino.home;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.home.dto.HomeActivityDto;
import mk.ukim.finki.wp.kino.home.dto.HomeActivityType;
import mk.ukim.finki.wp.kino.user.entity.Rating;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/** The caller's latest rating/review action for each unique media target. */
@Service
public class HomeActivityService {

    static final int PAGE_SIZE = 6;
    private static final int ACTIVITY_LIMIT = 6;
    private static final Sort RATING_SORT =
            Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id"));
    private static final Sort REVIEW_SORT =
            Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
    private static final Comparator<Action> NEWEST_FIRST = Comparator
            .comparing(Action::activityAt, Comparator.reverseOrder())
            .thenComparing(Action::id, Comparator.nullsLast(Comparator.reverseOrder()))
            .thenComparing(action -> action.activityType().name());

    private final RatingRepository ratingRepository;
    private final ReviewRepository reviewRepository;
    private final MediaSnapshotService snapshotService;

    public HomeActivityService(RatingRepository ratingRepository,
                               ReviewRepository reviewRepository,
                               MediaSnapshotService snapshotService) {
        this.ratingRepository = ratingRepository;
        this.reviewRepository = reviewRepository;
        this.snapshotService = snapshotService;
    }

    /** Private and deliberately uncached: both the rows and their scores are user-specific. */
    @Transactional(readOnly = true)
    public List<HomeActivityDto> list(Long userId) {
        List<Action> latestActions = latestActions(userId);
        List<HomeActivityDto> activity = new ArrayList<>(latestActions.size());
        for (Action action : latestActions) {
            activity.add(toDto(userId, action));
        }
        return List.copyOf(activity);
    }

    /**
     * Merges the two repository-sorted streams instead of concatenating pages. Once six
     * targets have been seen, every unseen action is older and cannot change the result.
     */
    private List<Action> latestActions(Long userId) {
        ActionCursor<Rating> ratings = new ActionCursor<>(
                pageable -> ratingRepository.findByUserId(userId, pageable), Action::of, RATING_SORT);
        ActionCursor<Review> reviews = new ActionCursor<>(
                pageable -> reviewRepository.findByUserId(userId, pageable), Action::of, REVIEW_SORT);

        Map<Target, Action> uniqueTargets = new LinkedHashMap<>();
        while (uniqueTargets.size() < ACTIVITY_LIMIT) {
            Action rating = ratings.peek();
            Action review = reviews.peek();
            if (rating == null && review == null) {
                break;
            }

            Action next;
            if (review == null) {
                next = ratings.next();
            } else if (rating == null) {
                next = reviews.next();
            } else if (NEWEST_FIRST.compare(rating, review) <= 0) {
                next = ratings.next();
            } else {
                next = reviews.next();
            }
            uniqueTargets.putIfAbsent(next.target(), next);
        }
        return List.copyOf(uniqueTargets.values());
    }

    private HomeActivityDto toDto(Long userId, Action action) {
        Target target = action.target();
        Rating currentRating = action.rating();
        if (currentRating == null) {
            currentRating = ratingRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                            userId, target.itemType(), target.tmdbId(),
                            target.seasonNumber(), target.episodeNumber())
                    .orElse(null);
        }

        Integer score = action.score();
        if (score == null) {
            score = latestScore(userId, target, currentRating);
        }
        DisplayMetadata metadata = metadata(target, currentRating);

        return new HomeActivityDto(
                target.itemType(),
                target.itemType() == MediaItemType.MOVIE ? MediaType.MOVIE : MediaType.TV,
                target.tmdbId(),
                detailId(target, action, currentRating),
                metadata.title(),
                metadata.subtitle(),
                metadata.posterUrl(),
                metadata.releaseDate(),
                action.activityType(),
                action.activityAt(),
                score,
                target.seasonNumber(),
                target.episodeNumber()
        );
    }

    /** A null-score winning review inherits the newest score still stored for its target. */
    private Integer latestScore(Long userId, Target target, Rating currentRating) {
        Action latest = currentRating != null && currentRating.getScore() != null
                ? Action.of(currentRating)
                : null;
        Review scoredReview = reviewRepository
                .findFirstByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumberAndScoreIsNotNullAndEntryTypeOrderByCreatedAtDescIdDesc(
                        userId, target.itemType(), target.tmdbId(),
                        target.seasonNumber(), target.episodeNumber(), ReviewEntryType.REVIEW)
                .orElse(null);
        if (scoredReview != null) {
            Action candidate = Action.of(scoredReview);
            if (latest == null || NEWEST_FIRST.compare(candidate, latest) < 0) {
                latest = candidate;
            }
        }
        return latest == null ? null : latest.score();
    }

    /** Only the final six targets reach this method; scanned duplicate rows do not. */
    private DisplayMetadata metadata(Target target, Rating currentRating) {
        if (currentRating != null) {
            return new DisplayMetadata(
                    titleOrUnknown(currentRating.getTitle()),
                    currentRating.getSubtitle(),
                    currentRating.getPosterUrl(),
                    currentRating.getReleaseDate() == null ? null : currentRating.getReleaseDate().toString());
        }
        try {
            MediaSnapshotDto snapshot = snapshotService.resolve(
                    target.itemType(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
            if (snapshot != null) {
                return new DisplayMetadata(
                        titleOrUnknown(snapshot.getTitle()),
                        snapshot.getSubtitle(),
                        snapshot.getPosterUrl(),
                        snapshot.getReleaseDate());
            }
        } catch (RuntimeException e) {
            // One stale/deleted TMDB target must not hide the caller's other activity.
        }
        return new DisplayMetadata("Unknown title", null, null, null);
    }

    private static Long detailId(Target target, Action action, Rating currentRating) {
        if (target.itemType() != MediaItemType.EPISODE) {
            return target.tmdbId();
        }
        Long parentId = currentRating == null ? null : currentRating.getParentTmdbId();
        if (parentId == null) {
            parentId = action.parentTmdbId();
        }
        return parentId == null ? target.tmdbId() : parentId;
    }

    private static String titleOrUnknown(String title) {
        return title == null || title.isBlank() ? "Unknown title" : title;
    }

    private static Instant timestamp(Instant value) {
        return value == null ? Instant.EPOCH : value;
    }

    private record Target(
            MediaItemType itemType,
            Long tmdbId,
            Integer seasonNumber,
            Integer episodeNumber
    ) {}

    private record Action(
            Target target,
            Long parentTmdbId,
            HomeActivityType activityType,
            Instant activityAt,
            Long id,
            Integer score,
            Rating rating
    ) {
        private static Action of(Rating rating) {
            Target target = new Target(rating.getItemType(), rating.getTmdbId(),
                    rating.getSeasonNumber(), rating.getEpisodeNumber());
            return new Action(target, rating.getParentTmdbId(), HomeActivityType.RATING,
                    timestamp(rating.getUpdatedAt()), rating.getId(), rating.getScore(), rating);
        }

        private static Action of(Review review) {
            Target target = new Target(review.getItemType(), review.getTmdbId(),
                    review.getSeasonNumber(), review.getEpisodeNumber());
            return new Action(target, review.getParentTmdbId(), HomeActivityType.REVIEW,
                    timestamp(review.getCreatedAt()), review.getId(), review.getScore(), null);
        }
    }

    private record DisplayMetadata(
            String title,
            String subtitle,
            String posterUrl,
            String releaseDate
    ) {}

    /** A lazy, sorted page cursor; only one small page per action type is held at a time. */
    private static final class ActionCursor<T> {
        private final Function<Pageable, Page<T>> loader;
        private final Function<T, Action> mapper;
        private final Sort sort;
        private Page<T> currentPage;
        private List<T> content = List.of();
        private int index;
        private int nextPage;
        private boolean exhausted;
        private Action head;

        private ActionCursor(Function<Pageable, Page<T>> loader,
                             Function<T, Action> mapper,
                             Sort sort) {
            this.loader = loader;
            this.mapper = mapper;
            this.sort = sort;
        }

        private Action peek() {
            if (head == null && ensureContent()) {
                head = mapper.apply(content.get(index));
            }
            return head;
        }

        private Action next() {
            Action result = peek();
            if (result != null) {
                index++;
                head = null;
            }
            return result;
        }

        private boolean ensureContent() {
            if (exhausted) {
                return false;
            }
            if (index < content.size()) {
                return true;
            }
            if (currentPage != null && !currentPage.hasNext()) {
                exhausted = true;
                return false;
            }

            Page<T> page = loader.apply(PageRequest.of(nextPage++, PAGE_SIZE, sort));
            if (page == null || page.getContent() == null || page.getContent().isEmpty()) {
                exhausted = true;
                return false;
            }
            currentPage = page;
            content = page.getContent();
            index = 0;
            return true;
        }
    }
}
