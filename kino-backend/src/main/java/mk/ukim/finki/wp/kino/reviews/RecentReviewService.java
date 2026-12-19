package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.reviews.dto.RecentReviewDto;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Builds the public six-target review feed without exposing review-log ownership data. */
@Service
public class RecentReviewService {
    static final int LIMIT = 6;
    static final int PAGE_SIZE = 6;
    private static final Sort REVIEW_SORT =
            Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));

    private final ReviewRepository repository;
    private final MediaSnapshotService snapshotService;
    private final ReviewMetadataService metadataService;

    /** Original isolated-unit-test constructor; legacy rows use the direct cached fallback. */
    public RecentReviewService(ReviewRepository repository, MediaSnapshotService snapshotService) {
        this(repository, snapshotService, null);
    }

    @Autowired
    public RecentReviewService(ReviewRepository repository, MediaSnapshotService snapshotService,
                               ReviewMetadataService metadataService) {
        this.repository = repository;
        this.snapshotService = snapshotService;
        this.metadataService = metadataService;
    }

    @Transactional(readOnly = true)
    public List<RecentReviewDto> recent() {
        Map<Target, Review> unique = new LinkedHashMap<>();
        int pageNumber = 0;
        boolean exhausted = false;

        // Fetch only the sorted pages needed to find six distinct targets.  In
        // particular, do not fetch page N+1 after page N completes the feed.
        while (unique.size() < LIMIT && !exhausted) {
            Page<Review> page = repository.findAllByOrderByCreatedAtDescIdDesc(
                    PageRequest.of(pageNumber++, PAGE_SIZE, REVIEW_SORT));
            if (page == null || page.getContent() == null || page.getContent().isEmpty()) {
                break;
            }
            for (Review review : page.getContent()) {
                if (review == null) {
                    continue;
                }
                unique.putIfAbsent(Target.from(review), review);
                if (unique.size() == LIMIT) {
                    break;
                }
            }
            exhausted = !page.hasNext();
        }

        // Metadata is intentionally resolved only after deduplication has
        // selected the final six, never for duplicate rows scanned past them.
        Map<Review, MediaSnapshotDto> batch = metadataService == null
                ? Map.of() : metadataService.snapshots(unique.values());
        List<RecentReviewDto> result = new ArrayList<>(unique.size());
        for (Review review : unique.values()) {
            result.add(metadataService == null ? toDto(review) : toDto(review, batch.get(review)));
        }
        return List.copyOf(result);
    }

    private RecentReviewDto toDto(Review review) {
        return toDto(review, metadata(review));
    }

    private RecentReviewDto toDto(Review review, MediaSnapshotDto snapshot) {
        String title = snapshot == null || blank(snapshot.getTitle())
                ? "Unknown title" : snapshot.getTitle();
        Long detailId = review.getItemType() == MediaItemType.EPISODE
                && review.getParentTmdbId() != null
                ? review.getParentTmdbId() : review.getTmdbId();
        String author = review.getUser() == null || blank(review.getUser().getDisplayName())
                ? "Unknown" : review.getUser().getDisplayName();

        return new RecentReviewDto(
                review.getId(),
                review.getItemType(),
                review.getItemType() == MediaItemType.MOVIE ? MediaType.MOVIE : MediaType.TV,
                review.getTmdbId(),
                detailId,
                title,
                snapshot == null ? null : snapshot.getSubtitle(),
                snapshot == null ? null : snapshot.getPosterUrl(),
                snapshot == null ? null : snapshot.getReleaseDate(),
                author,
                review.getScore(),
                review.getCreatedAt() == null ? Instant.EPOCH : review.getCreatedAt(),
                review.getSeasonNumber(),
                review.getEpisodeNumber());
    }

    private MediaSnapshotDto metadata(Review review) {
        if (!review.hasIncompleteSnapshot()) {
            return review.toSnapshot();
        }
        try {
            return snapshotService.resolve(review.getItemType(), review.getTmdbId(),
                    review.getSeasonNumber(), review.getEpisodeNumber());
        } catch (RuntimeException ex) {
            // A deleted/stale TMDB target must not hide the rest of the feed.
            return null;
        }
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private record Target(
            MediaItemType itemType,
            Long tmdbId,
            Integer seasonNumber,
            Integer episodeNumber
    ) {
        private static Target from(Review review) {
            return new Target(review.getItemType(), review.getTmdbId(),
                    review.getSeasonNumber(), review.getEpisodeNumber());
        }
    }
}
