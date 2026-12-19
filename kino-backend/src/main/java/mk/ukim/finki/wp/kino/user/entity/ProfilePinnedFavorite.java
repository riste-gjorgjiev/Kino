package mk.ukim.finki.wp.kino.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;

import java.time.LocalDate;

/** One of four profile slots, referencing an existing MOVIE/TV like. */
@Entity
@Table(name = "profile_pinned_favorites", uniqueConstraints = {
        @UniqueConstraint(name = "uk_profile_pinned_favorites_target",
                columnNames = {"user_id", "item_type", "tmdb_id"}),
        @UniqueConstraint(name = "uk_profile_pinned_favorites_favorite", columnNames = {"favorite_item_id"})
})
@IdClass(ProfilePinnedFavoriteId.class)
@Getter
@Setter
@NoArgsConstructor
public class ProfilePinnedFavorite {
    @Id
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Id
    @Column(name = "slot_position", nullable = false)
    private Integer slotPosition;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "favorite_item_id", nullable = false, unique = true)
    private FavoriteItem favoriteItem;

    @Enumerated(EnumType.STRING)
    @Column(name = "item_type", nullable = false, length = 10)
    private MediaItemType itemType;

    @Column(name = "tmdb_id", nullable = false)
    private Long tmdbId;

    @Column(nullable = false, length = 1000)
    private String title;

    @Column(length = 1000)
    private String subtitle;

    @Column(name = "poster_url", length = 1000)
    private String posterUrl;

    @Column(name = "release_date")
    private LocalDate releaseDate;

    public void applySnapshot(MediaSnapshotDto snapshot) {
        if (snapshot == null) return;
        this.title = snapshot.getTitle();
        this.subtitle = snapshot.getSubtitle();
        this.posterUrl = snapshot.getPosterUrl();
        this.releaseDate = parseDate(snapshot.getReleaseDate());
    }

    public void copySnapshot(FavoriteItem favorite) {
        this.title = favorite.getTitle();
        this.subtitle = favorite.getSubtitle();
        this.posterUrl = favorite.getPosterUrl();
        this.releaseDate = favorite.getReleaseDate();
    }

    private static LocalDate parseDate(String value) {
        if (value == null || value.length() < 10) return null;
        try {
            return LocalDate.parse(value.substring(0, 10));
        } catch (RuntimeException e) {
            return null;
        }
    }
}
