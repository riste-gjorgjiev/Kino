package mk.ukim.finki.wp.kino.watchlist;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import mk.ukim.finki.wp.kino.watchlist.dto.AddWatchlistItemRequest;
import mk.ukim.finki.wp.kino.watchlist.dto.WatchlistEntryDto;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;

@Service
public class WatchlistService {

    static final int PAGE_SIZE = 20;

    private final WatchlistItemRepository itemRepository;
    private final UserRepository userRepository;
    private final MediaSnapshotService snapshotService;

    public WatchlistService(WatchlistItemRepository itemRepository,
                            UserRepository userRepository,
                            MediaSnapshotService snapshotService) {
        this.itemRepository = itemRepository;
        this.userRepository = userRepository;
        this.snapshotService = snapshotService;
    }

    /**
     * Idempotent save: returns the row and whether it was created. Re-saving an
     * existing entry refreshes its display snapshot but keeps its position.
     */
    @Transactional
    public SaveResult add(Long userId, AddWatchlistItemRequest request) {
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

        Long parentId = type == MediaItemType.EPISODE ? request.tmdbId() : null;
        var existing = itemRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, type, request.tmdbId(), season, episode);

        if (existing.isPresent()) {
            WatchlistItem item = existing.get();
            item.applySnapshot(snapshotService.resolve(type, request.tmdbId(), season, episode));
            return new SaveResult(itemRepository.save(item), false);
        }

        MediaSnapshotDto snapshot = snapshotService.resolve(type, request.tmdbId(), season, episode);
        WatchlistItem item = new WatchlistItem();
        item.setUser(userRepository.getReferenceById(userId));
        item.setItemType(type);
        item.setTmdbId(request.tmdbId());
        item.setParentTmdbId(parentId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.applySnapshot(snapshot);

        try {
            return new SaveResult(itemRepository.saveAndFlush(item), true);
        } catch (DataIntegrityViolationException e) {
            // Lost a race with a concurrent identical save: the winner's row is the answer.
            return itemRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                            userId, type, request.tmdbId(), season, episode)
                    .map(winner -> new SaveResult(winner, false))
                    .orElseThrow(() -> e);
        }
    }

    @Transactional
    public void remove(Long userId, Long itemId) {
        // One statement covers both missing and foreign rows: neither is the caller's.
        if (itemRepository.deleteByIdAndUserId(itemId, userId) == 0) {
            throw new NotFoundException("Watchlist item " + itemId + " was not found");
        }
    }

    @Transactional(readOnly = true)
    public long count(Long userId) {
        return itemRepository.countByUserId(userId);
    }

    @Transactional(readOnly = true)
    public PagedResponseDto<WatchlistEntryDto> list(Long userId, int page, String sortBy, String sortOrder, MediaItemType itemType) {
        Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, PAGE_SIZE, sort(sortBy, sortOrder));
        Page<WatchlistItem> items = itemType == null
                ? itemRepository.findByUserId(userId, pageable)
                : itemRepository.findByUserIdAndItemType(userId, itemType, pageable);
        return new PagedResponseDto<>(
                pageable.getPageNumber() + 1,
                items.getTotalPages(),
                items.getContent().stream().map(WatchlistService::toDto).toList(),
                Math.toIntExact(items.getTotalElements())
        );
    }

    @Transactional(readOnly = true)
    public boolean isSaved(Long userId, MediaItemType type, long tmdbId) {
        return itemRepository.existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, type, tmdbId, null, null);
    }


    public static WatchlistEntryDto toDto(WatchlistItem item) {
        boolean episode = item.getItemType() == MediaItemType.EPISODE;
        return new WatchlistEntryDto(
                item.getId(),
                item.getItemType(),
                item.getItemType() == MediaItemType.MOVIE ? MediaType.MOVIE : MediaType.TV,
                item.getTmdbId(),
                item.getTitle(),
                item.getSubtitle(),
                item.getPosterUrl(),
                item.getReleaseDate() == null ? null : item.getReleaseDate().toString(),
                item.getVoteAverage(),
                item.getCreatedAt() == null ? Instant.now() : item.getCreatedAt(),
                episode ? item.getParentTmdbId() : item.getTmdbId(),
                item.getSeasonNumber(),
                item.getEpisodeNumber()
        );
    }

    private static Sort sort(String sortBy, String sortOrder) {
        Sort.Direction direction = "asc".equalsIgnoreCase(sortOrder) ? Sort.Direction.ASC : Sort.Direction.DESC;
        String property = switch (sortBy == null ? "added" : sortBy.toLowerCase(Locale.ROOT)) {
            case "title" -> "title";
            case "releasedate" -> "releaseDate";
            case "rating" -> "voteAverage";
            default -> "createdAt";
        };
        // Always tie-break on id so equal titles/dates keep a stable order.
        return Sort.by(new Sort.Order(direction, property), Sort.Order.desc("id"));
    }

    private static Integer require(Integer value, String name) {
        if (value == null) {
            throw new ConflictException(name + " is required for EPISODE items");
        }
        return value;
    }

    public record SaveResult(WatchlistItem item, boolean created) {

        public WatchlistEntryDto dto() {
            return toDto(item);
        }
    }
}
