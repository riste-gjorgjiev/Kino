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
 * One favorited title for one user. Mirrors {@link WatchlistItem}: display fields are
 * a save-time snapshot, and an episode row keeps its parent show id plus season and
 * episode numbers.
 */
@Entity
@Table(name = "favorite_items", uniqueConstraints = @UniqueConstraint(
        name = "uk_favorite_items_owner",
        columnNames = {"user_id", "item_type", "tmdb_id", "season_number", "episode_number"}
))
@Getter
@Setter
@NoArgsConstructor
public class FavoriteItem {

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

    public void applySnapshot(MediaSnapshotDto snapshot) {
        this.title = snapshot.getTitle();
        this.subtitle = snapshot.getSubtitle();
        this.posterUrl = snapshot.getPosterUrl();
        this.releaseDate = parseDate(snapshot.getReleaseDate());
        this.voteAverage = snapshot.getRating();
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
