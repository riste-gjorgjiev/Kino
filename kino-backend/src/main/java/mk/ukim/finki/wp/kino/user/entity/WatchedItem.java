package mk.ukim.finki.wp.kino.user.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;

import java.time.Instant;
import java.time.LocalDate;

/** One user's current watched marker for a movie, show, or episode. Diary history lives in reviews. */
@Entity
@Table(name = "watched_items", uniqueConstraints = @UniqueConstraint(
        name = "uk_watched_items_owner",
        columnNames = {"user_id", "item_type", "tmdb_id", "season_number", "episode_number"}
))
@Getter
@Setter
@NoArgsConstructor
public class WatchedItem {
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

    /** Nullable only for legacy review-only rows whose snapshot has not been reconciled yet. */
    @Column(length = 1000)
    private String title;

    @Column(length = 1000)
    private String subtitle;

    @Column(name = "poster_url", length = 1000)
    private String posterUrl;

    @Column(name = "release_date")
    private LocalDate releaseDate;

    @Column(name = "vote_average")
    private Double voteAverage;

    @Column(name = "last_watched_on", nullable = false)
    private LocalDate lastWatchedOn;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public void applySnapshot(MediaSnapshotDto snapshot) {
        if (snapshot == null) return;
        this.title = snapshot.getTitle();
        this.subtitle = snapshot.getSubtitle();
        this.posterUrl = snapshot.getPosterUrl();
        this.releaseDate = parseDate(snapshot.getReleaseDate());
        this.voteAverage = snapshot.getRating();
    }

    public MediaSnapshotDto toSnapshot() {
        String displayTitle = title == null || title.isBlank() ? "Unknown title" : title;
        return new MediaSnapshotDto(displayTitle, subtitle, posterUrl,
                releaseDate == null ? null : releaseDate.toString(), voteAverage);
    }

    public boolean hasIncompleteSnapshot() {
        return title == null || title.isBlank();
    }

    private static LocalDate parseDate(String value) {
        if (value == null || value.length() < 10) return null;
        try {
            return LocalDate.parse(value.substring(0, 10));
        } catch (RuntimeException e) {
            return null;
        }
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }
}
