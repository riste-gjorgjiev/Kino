package mk.ukim.finki.wp.kino.watched.dto;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;

import java.util.List;

public record WatchedCheckResponse(
        MediaItemType mediaType,
        List<Long> watchedTmdbIds
) {
    public WatchedCheckResponse {
        watchedTmdbIds = watchedTmdbIds == null ? List.of() : List.copyOf(watchedTmdbIds);
    }
}
