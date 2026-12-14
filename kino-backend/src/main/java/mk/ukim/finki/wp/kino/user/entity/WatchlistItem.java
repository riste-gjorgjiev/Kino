package mk.ukim.finki.wp.kino.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;

import java.time.Instant;
import java.time.LocalDate;

/**
 * One saved title for one user.
 *
 * <p>Display fields are a snapshot taken when the title is saved, so the watchlist
 * renders without calling TMDB. {@code tmdbId} is the movie/TV id; for an episode it
 * is the parent show id and {@code detailTmdbId} holds the show id as well, while
 * season/episode numbers pin the exact episode.</p>
 */
@Entity
@Table(name = "watchlist_items", uniqueConstraints = @UniqueConstraint(
        name = "uk_watchlist_items_owner",
        columnNames = {"user_id", "item_type", "tmdb_id", "season_number", "episode_number"}
))
@Getter
@Setter
@NoArgsConstructor
public class WatchlistItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(name = "item_type", nullable = false, length = 10)
    private MediaItemType itemType;

    @Column(name = "tmdb_id", nullable = false)
    private Long tmdbId;

    @Column(name = "parent_tmdb_id")
    private Long parentTmdbId;

    @Column(name = "season_number")
    private Integer seasonNumber;

    @Column(name = "episode_number")
    private Integer episodeNumber;

    @Column(nullable = false, length = 1000)
    private String title;

    @Column(length = 1000)
    private String subtitle;

    @Column(name = "poster_url", length = 1000)
    private String posterUrl;

    @Column(name = "release_date")
    private LocalDate releaseDate;

    @Column(name = "vote_average")
    private Double voteAverage;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    /**
     * Refreshes the display snapshot from TMDB, keeping the row's identity and
     * position in the list.
     */
    public void applySnapshot(MediaSnapshotDto snapshot) {
        this.title = snapshot.getTitle();
        this.subtitle = snapshot.getSubtitle();
        this.posterUrl = snapshot.getPosterUrl();
        this.releaseDate = parseDate(snapshot.getReleaseDate());
        this.voteAverage = snapshot.getRating();
    }

    public MediaSnapshotDto toSnapshot() {
        MediaSnapshotDto snapshot = new MediaSnapshotDto();
        snapshot.setTitle(title);
        snapshot.setSubtitle(subtitle);
        snapshot.setPosterUrl(posterUrl);
        snapshot.setReleaseDate(releaseDate == null ? null : releaseDate.toString());
        snapshot.setRating(voteAverage);
        return snapshot;
    }

    private static LocalDate parseDate(String value) {
        if (value == null || value.length() < 10) {
            return null;
        }
        try {
            return LocalDate.parse(value.substring(0, 10));
        } catch (RuntimeException e) {
            return null;
        }
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }
}
