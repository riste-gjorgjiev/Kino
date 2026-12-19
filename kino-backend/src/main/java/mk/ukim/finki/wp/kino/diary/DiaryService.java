package mk.ukim.finki.wp.kino.diary;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.reviews.ReviewMetadataService;
import mk.ukim.finki.wp.kino.reviews.ReviewService;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Private, dated REVIEW + WATCH history with stable full-target pagination. */
@Service
public class DiaryService {
    static final int PAGE_SIZE = 20;

    private final ReviewRepository reviews;
    private final ReviewMetadataService metadataService;

    public DiaryService(ReviewRepository reviews, ReviewMetadataService metadataService) {
        this.reviews = reviews;
        this.metadataService = metadataService;
    }

    @Transactional(readOnly = true)
    public PagedResponseDto<ReviewDto> list(Long userId, int page, Integer year, MediaItemType mediaType) {
        if (year != null && (year < 1 || year > 9999)) {
            throw new BadRequestException("year must be between 1 and 9999");
        }
        LocalDate start = year == null ? null : LocalDate.of(year, 1, 1);
        LocalDate end = year == null ? null : start.plusYears(1);
        Pageable pageable = PageRequest.of(Math.max(1, page) - 1, PAGE_SIZE,
                Sort.by(Sort.Order.desc("watchedOn"), Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<Review> result = reviews.searchDiary(userId, start, end, mediaType, pageable);
        List<Review> rows = result.getContent();
        Map<Review, MediaSnapshotDto> snapshots = metadataService.snapshots(rows);
        Set<MediaTarget> likes = metadataService.likedTargets(userId, rows);

        List<ReviewDto> items = rows.stream().map(review -> {
            MediaSnapshotDto snapshot = snapshots.get(review);
            ReviewDto dto = ReviewService.toDto(review, userId,
                    snapshot == null ? review.toSnapshot() : snapshot);
            dto.setLiked(likes.contains(new MediaTarget(review.getItemType(), review.getTmdbId(),
                    review.getSeasonNumber(), review.getEpisodeNumber())));
            return dto;
        }).toList();
        return new PagedResponseDto<>(result.getNumber() + 1, result.getTotalPages(), items,
                Math.toIntExact(result.getTotalElements()));
    }
}
