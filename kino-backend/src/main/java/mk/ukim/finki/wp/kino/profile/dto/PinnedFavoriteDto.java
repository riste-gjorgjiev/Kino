package mk.ukim.finki.wp.kino.profile.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;

/** A profile pin slot; empty slots retain their position and have null details. */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@JsonInclude(JsonInclude.Include.ALWAYS)
public class PinnedFavoriteDto {
    private Integer slotPosition;
    private Long favoriteItemId;
    private MediaItemType itemType;
    private MediaType mediaType;
    private Long tmdbId;
    private Long detailId;
    private String title;
    private String subtitle;
    private String posterUrl;
    private String releaseDate;

    public static PinnedFavoriteDto empty(int slotPosition) {
        return new PinnedFavoriteDto(slotPosition, null, null, null, null, null,
                null, null, null, null);
    }

    public Integer getReleaseYear() {
        if (releaseDate == null || releaseDate.length() < 4) return null;
        try {
            return Integer.valueOf(releaseDate.substring(0, 4));
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
