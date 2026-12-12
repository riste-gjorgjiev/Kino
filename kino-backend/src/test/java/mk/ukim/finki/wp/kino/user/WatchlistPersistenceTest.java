package mk.ukim.finki.wp.kino.user;

import mk.ukim.finki.wp.kino.config.CacheConfig;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.entity.WatchlistItem;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Repository contract.
 *
 * <p>The {@code uk_watchlist_items_owner} unique index (with {@code NULLS NOT DISTINCT})
 * is a PostgreSQL feature that H2 does not enforce even though it reports it, so the
 * duplicate/CHECK constraints are verified against real PostgreSQL instead
 * (see docs/RUNNING.md). These tests cover everything the in-memory database models
 * faithfully: mapping, snapshot round-trips, ownership filters and ordering.</p>
 */
@DataJpaTest
@Import(CacheConfig.class)
class WatchlistPersistenceTest {

    @Autowired
    private WatchlistItemRepository watchlistItemRepository;

    @Autowired
    private UserRepository userRepository;

    private User owner;
    private User other;

    @BeforeEach
    void setUp() {
        owner = userRepository.saveAndFlush(new User("owner@example.com", "$2a$10$hash", "Owner"));
        other = userRepository.saveAndFlush(new User("other@example.com", "$2a$10$hash", "Other"));
    }

    @Test
    void savesMovieAndRoundTripsSnapshot() {
        WatchlistItem saved = watchlistItemRepository.saveAndFlush(movie(owner, 550L));

        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getCreatedAt()).isNotNull();
        assertThat(saved.toSnapshot().getTitle()).isEqualTo("Fight Club");
        assertThat(saved.toSnapshot().getReleaseDate()).isEqualTo("1999-10-15");
        assertThat(saved.getSeasonNumber()).isNull();
    }

    @Test
    void applySnapshotRefreshesDisplayFieldsOnly() {
        WatchlistItem saved = watchlistItemRepository.saveAndFlush(movie(owner, 550L));
        var originalCreatedAt = saved.getCreatedAt();
        var snapshot = new mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto(
                "Fight Club (Remaster)", null, "https://img/new.jpg", "1999-10-15", 8.5);

        saved.applySnapshot(snapshot);
        WatchlistItem reloaded = watchlistItemRepository.saveAndFlush(saved);

        assertThat(reloaded.getTitle()).isEqualTo("Fight Club (Remaster)");
        assertThat(reloaded.getVoteAverage()).isEqualTo(8.5);
        assertThat(reloaded.getCreatedAt()).isEqualTo(originalCreatedAt);
        assertThat(reloaded.getTmdbId()).isEqualTo(550L);
    }

    @Test
    void movieAndEpisodeWithTheSameTmdbIdCoexist() {
        watchlistItemRepository.saveAndFlush(movie(owner, 1396L));
        watchlistItemRepository.saveAndFlush(episode(owner, 1396L, 1, 2));

        assertThat(watchlistItemRepository.findByUserId(owner.getId(), PageRequest.of(0, 20)).getTotalElements())
                .isEqualTo(2);
    }

    @Test
    void listsOnlyOwnItemsFilteredByType() {
        watchlistItemRepository.saveAndFlush(movie(owner, 550L));
        watchlistItemRepository.saveAndFlush(episode(owner, 1396L, 1, 2));
        watchlistItemRepository.saveAndFlush(movie(other, 550L));

        Page<WatchlistItem> all = watchlistItemRepository.findByUserId(owner.getId(), PageRequest.of(0, 20));
        Page<WatchlistItem> movies = watchlistItemRepository.findByUserIdAndItemType(
                owner.getId(), MediaItemType.MOVIE, PageRequest.of(0, 20));

        assertThat(all.getTotalElements()).isEqualTo(2);
        assertThat(movies.getTotalElements()).isEqualTo(1);
        assertThat(watchlistItemRepository.countByUserId(owner.getId())).isEqualTo(2);
        assertThat(watchlistItemRepository.countByUserId(other.getId())).isEqualTo(1);
    }

    @Test
    void findByIdAndUserIdHidesOtherUsersItems() {
        WatchlistItem others = watchlistItemRepository.saveAndFlush(movie(other, 550L));

        assertThat(watchlistItemRepository.findByIdAndUserId(others.getId(), owner.getId())).isEmpty();
        assertThat(watchlistItemRepository.findByIdAndUserId(others.getId(), other.getId())).isPresent();
    }

    @Test
    void findByOwnerKeyMatchesNullSeasonForMovies() {
        watchlistItemRepository.saveAndFlush(movie(owner, 550L));

        assertThat(watchlistItemRepository.findByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                owner.getId(), MediaItemType.MOVIE, 550L, null, null)).isPresent();
        assertThat(watchlistItemRepository.existsByUserIdAndItemTypeAndTmdbIdAndSeasonNumberAndEpisodeNumber(
                owner.getId(), MediaItemType.TV, 550L, null, null)).isFalse();
    }

    @Test
    void createdAtSortsNewestFirst() {
        watchlistItemRepository.saveAndFlush(movie(owner, 1L));
        watchlistItemRepository.saveAndFlush(movie(owner, 2L));

        Page<WatchlistItem> page = watchlistItemRepository.findByUserId(
                owner.getId(), PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "createdAt", "id")));

        assertThat(page.getContent().get(0).getTmdbId()).isEqualTo(2L);
    }

    static WatchlistItem movie(User user, long tmdbId) {
        WatchlistItem item = base(user, MediaItemType.MOVIE, tmdbId);
        item.setTitle("Fight Club");
        item.setPosterUrl("https://image.tmdb.org/t/p/w500/poster.jpg");
        item.setReleaseDate(java.time.LocalDate.of(1999, 10, 15));
        item.setVoteAverage(8.4);
        return item;
    }

    static WatchlistItem episode(User user, long showId, int season, int episode) {
        WatchlistItem item = base(user, MediaItemType.EPISODE, showId);
        item.setParentTmdbId(showId);
        item.setSeasonNumber(season);
        item.setEpisodeNumber(episode);
        item.setTitle("Breaking Bad — Cat's in the Bag…");
        item.setSubtitle("S1E2");
        item.setReleaseDate(java.time.LocalDate.of(2008, 1, 27));
        item.setVoteAverage(8.2);
        return item;
    }

    private static WatchlistItem base(User user, MediaItemType type, long tmdbId) {
        WatchlistItem item = new WatchlistItem();
        item.setUser(user);
        item.setItemType(type);
        item.setTmdbId(tmdbId);
        return item;
    }
}
