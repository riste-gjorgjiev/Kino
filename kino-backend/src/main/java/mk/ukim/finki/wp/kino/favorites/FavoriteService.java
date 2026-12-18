package mk.ukim.finki.wp.kino.favorites;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.favorites.dto.AddFavoriteItemRequest;
import mk.ukim.finki.wp.kino.favorites.dto.FavoriteEntryDto;
import mk.ukim.finki.wp.kino.user.entity.FavoriteItem;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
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

/**
 * Favorites: a separate list from the watchlist, so someone can want to watch a title
 * and can also simply like it, independently. Deliberately a near-copy of
 * {@link mk.ukim.finki.wp.kino.watchlist.WatchlistService}, sharing the twice-cached
 * {@link MediaSnapshotService} so a save never hits TMDB twice.
 */
@Service
public class FavoriteService {

    static final int PAGE_SIZE = 20;

    private final FavoriteItemRepository repository;
    private final UserRepository userRepository;
    private final MediaSnapshotService snapshotService;

    public FavoriteService(FavoriteItemRepository repository,
                           UserRepository userRepository,
                           MediaSnapshotService snapshotService) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.snapshotService = snapshotService;
    }

    /** Idempotent: re-favoriting refreshes the display snapshot and keeps the row. */
    @Transactional
    public SaveResult add(Long userId, AddFavoriteItemRequest request) {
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

        var existing = repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, type, request.tmdbId(), season, episode);

        if (existing.isPresent()) {
            FavoriteItem item = existing.get();
            item.applySnapshot(snapshotService.resolve(type, request.tmdbId(), season, episode));
            return new SaveResult(repository.save(item), false);
        }

        MediaSnapshotDto snapshot = snapshotService.resolve(type, request.tmdbId(), season, episode);
        FavoriteItem item = new FavoriteItem();
        item.setUser(userRepository.getReferenceById(userId));
        item.setItemType(type);
        item.setTmdbId(request.tmdbId());
        item.setParentTmdbId(type == MediaItemType.EPISODE ? request.tmdbId() : null);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.applySnapshot(snapshot);

        try {
            return new SaveResult(repository.saveAndFlush(item), true);
        } catch (DataIntegrityViolationException e) {
            // Lost a race with an identical favorite: the winner's row is the answer.
            return repository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                            userId, type, request.tmdbId(), season, episode)
                    .map(winner -> new SaveResult(winner, false))
                    .orElseThrow(() -> e);
        }
    }

    @Transactional
    public void remove(Long userId, Long itemId) {
        if (repository.deleteByIdAndUserId(itemId, userId) == 0) {
            throw new NotFoundException("Favorite " + itemId + " was not found");
        }
    }

    @Transactional(readOnly = true)
    public long count(Long userId) {
        return repository.countByUserId(userId);
    }

    @Transactional(readOnly = true)
    public PagedResponseDto<FavoriteEntryDto> list(Long userId, int page, MediaItemType itemType) {
        Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, PAGE_SIZE,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<FavoriteItem> items = itemType == null
                ? repository.findByUserId(userId, pageable)
                : repository.findByUserIdAndItemType(userId, itemType, pageable);
        return new PagedResponseDto<>(
                pageable.getPageNumber() + 1,
                items.getTotalPages(),
                items.getContent().stream().map(FavoriteService::toDto).toList(),
                Math.toIntExact(items.getTotalElements())
        );
    }

    @Transactional(readOnly = true)
    public boolean isFavorite(Long userId, MediaItemType type, long tmdbId) {
        return repository.existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                userId, type, tmdbId, null, null);
    }


    public static FavoriteEntryDto toDto(FavoriteItem item) {
        boolean episode = item.getItemType() == MediaItemType.EPISODE;
        return new FavoriteEntryDto(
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

    public record SaveResult(FavoriteItem item, boolean created) {

        public FavoriteEntryDto dto() {
            return toDto(item);
        }
    }

    private static Integer require(Integer value, String name) {
        if (value == null) {
            throw new ConflictException(name + " is required for EPISODE items");
        }
        return value;
    }
}
