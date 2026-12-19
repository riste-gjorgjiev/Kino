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
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;

import java.time.Instant;
import java.time.LocalDate;

/**
 * One entry in a user's review log for a title. Unlike the other user-owned tables
 * there is no unique owner key: a title can be reviewed many times, each entry with
 * its own watched date, text, optional score and rewatch flag.
 */
@Entity
@Table(name = "reviews")
@Getter
@Setter
@NoArgsConstructor
public class Review {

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

    @Column(nullable = false, length = 5000)
    private String body;

    @Enumerated(EnumType.STRING)
    @Column(name = "entry_type", nullable = false, length = 10)
    private ReviewEntryType entryType = ReviewEntryType.REVIEW;

    /** Optional historical 1–10 score, mirroring the ratings scale. */
    private Integer score;

    /** Actual watch date; all review and diary writes supply one. */
    @Column(name = "watched_on", nullable = false)
    private LocalDate watchedOn;

    /** Authoritative display metadata captured when this diary entry was written. */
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

    @Column(nullable = false)
    private boolean rewatch;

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
        return new MediaSnapshotDto(title, subtitle, posterUrl,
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
