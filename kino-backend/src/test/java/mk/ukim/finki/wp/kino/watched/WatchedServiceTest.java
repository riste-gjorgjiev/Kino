package mk.ukim.finki.wp.kino.watched;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.media.UserMediaWriteService;
import mk.ukim.finki.wp.kino.personal.PersonalStateService;
import mk.ukim.finki.wp.kino.personal.dto.PersonalBatchResponseDto;
import mk.ukim.finki.wp.kino.user.entity.WatchedItem;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchedItemRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import mk.ukim.finki.wp.kino.watched.dto.WatchedCheckRequest;
import mk.ukim.finki.wp.kino.watched.dto.WatchedCheckResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.stream.LongStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WatchedServiceTest {
    @Mock private WatchedItemRepository repository;
    @Mock private UserMediaWriteService writes;
    @Mock private MediaSnapshotService snapshots;
    @Mock private PersonalStateService personal;
    @Mock private ReviewRepository reviews;

    @Test
    void legacyRemoteReconciliationIsCappedAndPersonalStateIsBatched() {
        List<WatchedItem> rows = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            WatchedItem item = new WatchedItem();
            item.setId((long) i);
            item.setItemType(MediaItemType.MOVIE);
            item.setTmdbId(1000L + i);
            item.setLastWatchedOn(LocalDate.of(2026, 1, 1));
            item.setUpdatedAt(Instant.parse("2026-01-01T00:00:00Z"));
            rows.add(item);
        }
        when(repository.search(eq(7L), isNull(), isNull(), isNull(), isNull(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(rows, PageRequest.of(0, 20), rows.size()));
        when(personal.batch(eq(7L), anyList())).thenReturn(new PersonalBatchResponseDto(List.of()));
        when(snapshots.resolve(any(), anyLong(), any(), any())).thenReturn(
                new MediaSnapshotDto("Recovered", null, null, null, null));
        Clock clock = Clock.fixed(Instant.parse("2026-12-19T00:00:00Z"), ZoneOffset.UTC);
        WatchedService service = new WatchedService(repository, writes, snapshots, personal, clock, reviews);

        service.list(7L, 1, null, null, null, "recent", "desc");

        verify(snapshots, times(WatchedService.MAX_LEGACY_SNAPSHOT_RECONCILIATION))
                .resolve(any(), anyLong(), any(), any());
        verify(repository, times(WatchedService.MAX_LEGACY_SNAPSHOT_RECONCILIATION)).save(any());
        verify(personal, times(1)).batch(eq(7L), anyList());
        verify(personal, never()).get(any(), any());
        verify(reviews, times(1)).findReviewsByUserIdAndTmdbIdIn(eq(7L), anyCollection());
    }

    @Test
    void checkUsesOneUserScopedQueryAndNoSnapshotRatingOrPersonalQueries() {
        WatchedService service = service();
        WatchedCheckRequest request = new WatchedCheckRequest(MediaItemType.MOVIE, List.of(551L, 550L));
        when(repository.findWatchedTmdbIds(7L, MediaItemType.MOVIE, List.of(551L, 550L)))
                .thenReturn(List.of(550L, 551L));

        WatchedCheckResponse response = service.check(7L, request);

        assertEquals(MediaItemType.MOVIE, response.mediaType());
        assertEquals(List.of(550L, 551L), response.watchedTmdbIds());
        verify(repository).findWatchedTmdbIds(7L, MediaItemType.MOVIE, List.of(551L, 550L));
        verifyNoMoreInteractions(repository);
        verifyNoInteractions(writes, snapshots, personal, reviews);
    }

    @Test
    void checkRejectsInvalidTypesEmptyOversizedNonPositiveAndDuplicateIds() {
        WatchedService service = service();
        List<WatchedCheckRequest> invalid = List.of(
                new WatchedCheckRequest(null, List.of(550L)),
                new WatchedCheckRequest(MediaItemType.EPISODE, List.of(550L)),
                new WatchedCheckRequest(MediaItemType.MOVIE, null),
                new WatchedCheckRequest(MediaItemType.MOVIE, List.of()),
                new WatchedCheckRequest(MediaItemType.MOVIE, LongStream.rangeClosed(1, 501).boxed().toList()),
                new WatchedCheckRequest(MediaItemType.MOVIE, List.of(-550L)),
                new WatchedCheckRequest(MediaItemType.MOVIE, List.of(0L)),
                new WatchedCheckRequest(MediaItemType.MOVIE, Arrays.asList(550L, null)),
                new WatchedCheckRequest(MediaItemType.MOVIE, List.of(550L, 550L))
        );

        assertThrows(BadRequestException.class, () -> service.check(7L, null));
        for (WatchedCheckRequest request : invalid) {
            assertThrows(BadRequestException.class, () -> service.check(7L, request));
        }
        verifyNoInteractions(repository, writes, snapshots, personal, reviews);
    }

    @Test
    void checkAcceptsExactlyFiveHundredDistinctIds() {
        WatchedService service = service();
        List<Long> ids = LongStream.rangeClosed(1, WatchedService.MAX_CHECK_IDS).boxed().toList();
        when(repository.findWatchedTmdbIds(7L, MediaItemType.TV, ids)).thenReturn(List.of());

        WatchedCheckResponse response = service.check(7L, new WatchedCheckRequest(MediaItemType.TV, ids));

        assertEquals(MediaItemType.TV, response.mediaType());
        assertEquals(List.of(), response.watchedTmdbIds());
        verify(repository).findWatchedTmdbIds(7L, MediaItemType.TV, ids);
        verifyNoInteractions(writes, snapshots, personal, reviews);
    }

    private WatchedService service() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-19T00:00:00Z"), ZoneOffset.UTC);
        return new WatchedService(repository, writes, snapshots, personal, clock, reviews);
    }
}
