package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaType;
import mk.ukim.finki.wp.kino.profile.dto.PinnedFavoriteDto;
import mk.ukim.finki.wp.kino.user.entity.ProfilePinnedFavorite;

final class PinnedFavoriteMapper {
    private PinnedFavoriteMapper() {
    }

    static PinnedFavoriteDto toDto(ProfilePinnedFavorite pin) {
        if (pin == null) return null;
        MediaItemType itemType = pin.getItemType();
        Long tmdbId = pin.getTmdbId();
        return new PinnedFavoriteDto(
                pin.getSlotPosition(),
                pin.getFavoriteItem() == null ? null : pin.getFavoriteItem().getId(),
                itemType,
                itemType == null ? null : itemType == MediaItemType.MOVIE ? MediaType.MOVIE : MediaType.TV,
                tmdbId,
                tmdbId,
                pin.getTitle(),
                pin.getSubtitle(),
                pin.getPosterUrl(),
                pin.getReleaseDate() == null ? null : pin.getReleaseDate().toString());
    }
}
