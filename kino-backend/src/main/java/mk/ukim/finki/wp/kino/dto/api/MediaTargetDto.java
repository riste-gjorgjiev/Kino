package mk.ukim.finki.wp.kino.dto.api;

import mk.ukim.finki.wp.kino.media.MediaTarget;

public record MediaTargetDto(MediaItemType mediaType, Long tmdbId, Integer seasonNumber, Integer episodeNumber) {
    public static MediaTargetDto from(MediaTarget target) {
        return new MediaTargetDto(target.type(), target.tmdbId(), target.seasonNumber(), target.episodeNumber());
    }
}
