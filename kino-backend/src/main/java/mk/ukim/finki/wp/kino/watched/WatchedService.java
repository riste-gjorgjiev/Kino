package mk.ukim.finki.wp.kino.watched;

import mk.ukim.finki.wp.kino.dto.api.*;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.media.UserMediaWriteService;
import mk.ukim.finki.wp.kino.personal.PersonalStateService;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import mk.ukim.finki.wp.kino.watched.dto.MarkWatchedRequest;
import mk.ukim.finki.wp.kino.watched.dto.WatchedEntryDto;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Locale;

@Service
public class WatchedService {
    static final int PAGE_SIZE = 20;

    private final WatchedItemRepository repository;
    private final UserMediaWriteService writes;
    private final MediaSnapshotService snapshotService;
    private final PersonalStateService personalStateService;
    private final Clock clock;

    public WatchedService(WatchedItemRepository repository, UserMediaWriteService writes,
                          MediaSnapshotService snapshotService, PersonalStateService personalStateService,
                          Clock clock) {
        this.repository = repository;
        this.writes = writes;
        this.snapshotService = snapshotService;
        this.personalStateService = personalStateService;
        this.clock = clock;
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
        return new PagedResponseDto<>(result.getNumber() + 1, result.getTotalPages(),
                result.getContent().stream().map(item -> toDto(userId, item)).toList(),
                Math.toIntExact(result.getTotalElements()));
    }

    private WatchedEntryDto toDto(Long userId, WatchedItem item) {
        if (item.hasIncompleteSnapshot()) {
            try {
                item.applySnapshot(snapshotService.resolve(item.getItemType(), item.getTmdbId(),
                        item.getSeasonNumber(), item.getEpisodeNumber()));
                repository.save(item);
            } catch (RuntimeException ignored) {
                // Legacy metadata is best-effort; never hide the user's watched history.
            }
        }
        MediaSnapshotDto snapshot = item.toSnapshot();
        MediaTarget target = MediaTarget.of(item.getItemType(), item.getTmdbId(),
                item.getSeasonNumber(), item.getEpisodeNumber());
        boolean episode = item.getItemType() == MediaItemType.EPISODE;
        return new WatchedEntryDto(item.getId(), item.getItemType(),
                item.getItemType() == MediaItemType.MOVIE ? MediaType.MOVIE : MediaType.TV,
                item.getTmdbId(), episode ? item.getParentTmdbId() : item.getTmdbId(),
                snapshot.getTitle(), snapshot.getSubtitle(), snapshot.getPosterUrl(), snapshot.getReleaseDate(),
                snapshot.getRating(), item.getLastWatchedOn(), item.getUpdatedAt(),
                item.getSeasonNumber(), item.getEpisodeNumber(), personalStateService.get(userId, target));
    }

    public record MarkResult(boolean created, PersonalContextDto context) {}
}
