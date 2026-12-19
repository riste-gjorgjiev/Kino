package mk.ukim.finki.wp.kino.watched;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaTargetDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalContextDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.media.UserMediaWriteService;
import mk.ukim.finki.wp.kino.personal.PersonalStateService;
import mk.ukim.finki.wp.kino.personal.dto.PersonalBatchEntryDto;
import mk.ukim.finki.wp.kino.personal.dto.PersonalBatchResponseDto;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import mk.ukim.finki.wp.kino.watched.dto.MarkWatchedRequest;
import mk.ukim.finki.wp.kino.watched.dto.WatchedCheckRequest;
import mk.ukim.finki.wp.kino.watched.dto.WatchedCheckResponse;
import mk.ukim.finki.wp.kino.watched.dto.WatchedEntryDto;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class WatchedService {
    static final int PAGE_SIZE = 20;
    static final int MAX_LEGACY_SNAPSHOT_RECONCILIATION = 3;
    static final int MAX_CHECK_IDS = 500;

    private final WatchedItemRepository repository;
    private final UserMediaWriteService writes;
    private final MediaSnapshotService snapshotService;
    private final PersonalStateService personalStateService;
    private final Clock clock;
    private final ReviewRepository reviewRepository;

    /** Original constructor retained for isolated callers without review enrichment. */
    public WatchedService(WatchedItemRepository repository, UserMediaWriteService writes,
                          MediaSnapshotService snapshotService, PersonalStateService personalStateService,
                          Clock clock) {
        this(repository, writes, snapshotService, personalStateService, clock, null);
    }

    @Autowired
    public WatchedService(WatchedItemRepository repository, UserMediaWriteService writes,
                          MediaSnapshotService snapshotService, PersonalStateService personalStateService,
                          Clock clock, ReviewRepository reviewRepository) {
        this.repository = repository;
        this.writes = writes;
        this.snapshotService = snapshotService;
        this.personalStateService = personalStateService;
        this.clock = clock;
        this.reviewRepository = reviewRepository;
    }

    @Transactional(readOnly = true)
    public WatchedCheckResponse check(Long userId, WatchedCheckRequest request) {
        if (request == null || request.mediaType() == null
                || (request.mediaType() != MediaItemType.MOVIE && request.mediaType() != MediaItemType.TV)) {
            throw new BadRequestException("mediaType must be MOVIE or TV");
        }
        List<Long> tmdbIds = request.tmdbIds();
        if (tmdbIds == null || tmdbIds.isEmpty()) {
            throw new BadRequestException("tmdbIds must not be empty");
        }
        if (tmdbIds.size() > MAX_CHECK_IDS) {
            throw new BadRequestException("tmdbIds must contain at most 500 ids");
        }

        Set<Long> distinctIds = new LinkedHashSet<>();
        for (Long tmdbId : tmdbIds) {
            if (tmdbId == null || tmdbId <= 0) {
                throw new BadRequestException("tmdbIds must contain only positive ids");
            }
            if (!distinctIds.add(tmdbId)) {
                throw new BadRequestException("tmdbIds must be distinct");
            }
        }

        List<Long> watched = repository.findWatchedTmdbIds(userId, request.mediaType(), tmdbIds);
        List<Long> sortedWatched = watched == null ? List.of() : watched.stream().distinct().sorted().toList();
        return new WatchedCheckResponse(request.mediaType(), sortedWatched);
    }

    @Transactional
    public MarkResult mark(Long userId, MarkWatchedRequest request) {
        MediaTarget target = MediaTarget.of(request.mediaType(), request.tmdbId(),
                request.seasonNumber(), request.episodeNumber());
        MediaSnapshotDto snapshot = snapshotService.resolve(target.type(), target.tmdbId(),
                target.seasonNumber(), target.episodeNumber());
        boolean remove = request.removeFromWatchlist() == null || request.removeFromWatchlist();
        UserMediaWriteService.MarkResult mark = writes.markWatched(
                userId, target, snapshot, LocalDate.now(clock), remove, false);
        PersonalContextDto context = new PersonalContextDto(MediaTargetDto.from(target),
                mark.item().toSnapshot(), personalStateService.get(userId, target));
        return new MarkResult(mark.created(), context);
    }

    @Transactional
    public void unmark(Long userId, MediaItemType type, long tmdbId, Integer seasonNumber, Integer episodeNumber) {
        MediaTarget target = MediaTarget.of(type, tmdbId, seasonNumber, episodeNumber);
        repository.deleteByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
    }

    @Transactional(readOnly = true)
    public PagedResponseDto<WatchedEntryDto> list(Long userId, int page, MediaItemType itemType,
                                                   Integer minRating, Integer decade,
                                                   String sortBy, String sortOrder) {
        LocalDate releaseFrom = null;
        LocalDate releaseTo = null;
        if (decade != null) {
            if (decade % 10 != 0) throw new BadRequestException("decade must be a decade start such as 2020");
            releaseFrom = LocalDate.of(decade, 1, 1);
            releaseTo = releaseFrom.plusYears(10);
        }
        Sort.Direction direction = "asc".equalsIgnoreCase(sortOrder) ? Sort.Direction.ASC : Sort.Direction.DESC;
        String property = switch (sortBy == null ? "recent" : sortBy.toLowerCase(Locale.ROOT)) {
            case "recent", "watchedon", "watchedat" -> "lastWatchedOn";
            case "title" -> "title";
            case "releasedate" -> "releaseDate";
            case "rating" -> "r.score";
            default -> throw new BadRequestException("Unsupported sortBy value: " + sortBy);
        };
        Sort sort = Sort.by(new Sort.Order(direction, property), new Sort.Order(Sort.Direction.DESC, "id"));
        Page<WatchedItem> result = repository.search(userId, itemType, minRating, releaseFrom, releaseTo,
                PageRequest.of(Math.max(1, page) - 1, PAGE_SIZE, sort));
        List<WatchedItem> rows = result.getContent();
        Map<MediaTarget, PersonalStateDto> personal = personalStates(userId, rows);
        Set<MediaTarget> reviewed = reviewedTargets(userId, rows);

        List<WatchedEntryDto> items = new ArrayList<>(rows.size());
        int legacyAttempts = 0;
        for (WatchedItem item : rows) {
            if (item.hasIncompleteSnapshot() && legacyAttempts < MAX_LEGACY_SNAPSHOT_RECONCILIATION) {
                legacyAttempts++;
                reconcileLegacySnapshot(item);
            }
            MediaTarget target = target(item);
            PersonalStateDto state = personal.get(target);
            if (state == null) state = new PersonalStateDto(false, false, null, true, 0);
            WatchedEntryDto dto = toDto(item, state);
            dto.setHasReview(reviewed.contains(target));
            items.add(dto);
        }
        return new PagedResponseDto<>(result.getNumber() + 1, result.getTotalPages(), items,
                Math.toIntExact(result.getTotalElements()));
    }

    private Map<MediaTarget, PersonalStateDto> personalStates(Long userId, List<WatchedItem> rows) {
        if (rows == null || rows.isEmpty()) return Map.of();
        List<MediaTargetDto> targets = rows.stream().map(item -> MediaTargetDto.from(target(item))).toList();
        PersonalBatchResponseDto batch = personalStateService.batch(userId, targets);
        Map<MediaTarget, PersonalStateDto> states = new LinkedHashMap<>();
        if (batch == null || batch.items() == null) return states;
        for (PersonalBatchEntryDto entry : batch.items()) {
            if (entry == null || entry.target() == null) continue;
            MediaTargetDto target = entry.target();
            states.put(new MediaTarget(target.mediaType(), target.tmdbId(),
                    target.seasonNumber(), target.episodeNumber()), entry.personal());
        }
        return states;
    }

    private Set<MediaTarget> reviewedTargets(Long userId, List<WatchedItem> rows) {
        if (reviewRepository == null || rows == null || rows.isEmpty()) return Set.of();
        Set<Long> tmdbIds = new LinkedHashSet<>();
        for (WatchedItem item : rows) tmdbIds.add(item.getTmdbId());
        Set<MediaTarget> reviewed = new LinkedHashSet<>();
        List<Review> reviews = reviewRepository.findReviewsByUserIdAndTmdbIdIn(userId, tmdbIds);
        if (reviews != null) {
            for (Review review : reviews) {
                if (review != null) reviewed.add(target(review));
            }
        }
        return reviewed;
    }

    private void reconcileLegacySnapshot(WatchedItem item) {
        try {
            item.applySnapshot(snapshotService.resolve(item.getItemType(), item.getTmdbId(),
                    item.getSeasonNumber(), item.getEpisodeNumber()));
            repository.save(item);
        } catch (RuntimeException ignored) {
            // Best-effort and strictly capped; legacy metadata never hides current markers.
        }
    }

    private static MediaTarget target(WatchedItem item) {
        return new MediaTarget(item.getItemType(), item.getTmdbId(),
                item.getSeasonNumber(), item.getEpisodeNumber());
    }

    private static MediaTarget target(Review review) {
        return new MediaTarget(review.getItemType(), review.getTmdbId(),
                review.getSeasonNumber(), review.getEpisodeNumber());
    }

    private static WatchedEntryDto toDto(WatchedItem item, PersonalStateDto personal) {
        MediaSnapshotDto snapshot = item.toSnapshot();
        boolean episode = item.getItemType() == MediaItemType.EPISODE;
        return new WatchedEntryDto(item.getId(), item.getItemType(),
                item.getItemType() == MediaItemType.MOVIE ? MediaType.MOVIE : MediaType.TV,
                item.getTmdbId(), episode && item.getParentTmdbId() != null
                        ? item.getParentTmdbId() : item.getTmdbId(),
                snapshot.getTitle(), snapshot.getSubtitle(), snapshot.getPosterUrl(), snapshot.getReleaseDate(),
                snapshot.getRating(), item.getLastWatchedOn(), item.getUpdatedAt(),
                item.getSeasonNumber(), item.getEpisodeNumber(), personal);
    }

    public record MarkResult(boolean created, PersonalContextDto context) {}
}
