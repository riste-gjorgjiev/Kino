package mk.ukim.finki.wp.kino.logs;

import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaTargetDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;
import mk.ukim.finki.wp.kino.exception.BadRequestException;
import mk.ukim.finki.wp.kino.logs.dto.CreateLogRequest;
import mk.ukim.finki.wp.kino.logs.dto.LogResponseDto;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.media.UserMediaWriteService;
import mk.ukim.finki.wp.kino.personal.PersonalStateService;
import mk.ukim.finki.wp.kino.reviews.ReviewService;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;

@Service
public class LogService {
    private final UserMediaWriteService writes;
    private final ReviewRepository reviewRepository;
    private final UserRepository userRepository;
    private final MediaSnapshotService snapshotService;
    private final PersonalStateService personalStateService;
    private final Clock clock;

    public LogService(UserMediaWriteService writes, ReviewRepository reviewRepository,
                      UserRepository userRepository, MediaSnapshotService snapshotService,
                      PersonalStateService personalStateService, Clock clock) {
        this.writes = writes;
        this.reviewRepository = reviewRepository;
        this.userRepository = userRepository;
        this.snapshotService = snapshotService;
        this.personalStateService = personalStateService;
        this.clock = clock;
    }

    @Transactional
    public LogResponseDto create(Long userId, CreateLogRequest request) {
        MediaTarget target = MediaTarget.of(request.mediaType(), request.tmdbId(),
                request.seasonNumber(), request.episodeNumber());
        boolean clearRating = Boolean.TRUE.equals(request.clearRating());
        if (clearRating && request.rating() != null) {
            throw new BadRequestException("rating and clearRating are mutually exclusive");
        }
        LocalDate today = LocalDate.now(clock);
        if (request.watchedOn() != null && request.watchedOn().isAfter(today)) {
            throw new BadRequestException("watchedOn cannot be in the future");
        }
        String body = normalizeBody(request.reviewBody());
        boolean createsDiaryEntry = request.watchedOn() != null || body != null;
        if (!createsDiaryEntry && Boolean.TRUE.equals(request.rewatch())) {
            throw new BadRequestException("rewatch requires watchedOn or a non-blank reviewBody");
        }

        PersonalStateDto previous = personalStateService.get(userId, target);
        boolean rewatch = request.rewatch() != null ? request.rewatch()
                : previous.isWatched() || previous.getLogCount() > 0;
        MediaSnapshotDto snapshot = snapshotService.resolve(target.type(), target.tmdbId(),
                target.seasonNumber(), target.episodeNumber());
        LocalDate effectiveWatchDate = request.watchedOn() == null ? today : request.watchedOn();

        UserMediaWriteService.MarkResult mark = writes.markWatched(
                userId, target, snapshot, effectiveWatchDate, true, true);
        if (request.rating() != null) {
            writes.upsertRating(userId, target, request.rating(), snapshot);
        } else if (clearRating) {
            writes.clearRating(userId, target);
        }
        if (request.favorite() != null) {
            writes.setFavorite(userId, target, request.favorite(), snapshot);
        }

        Review diaryEntry = null;
        ReviewEntryType entryType = null;
        if (createsDiaryEntry) {
            entryType = body == null ? ReviewEntryType.WATCH : ReviewEntryType.REVIEW;
            diaryEntry = new Review();
            diaryEntry.setUser(userRepository.getReferenceById(userId));
            diaryEntry.setItemType(target.type());
            diaryEntry.setTmdbId(target.tmdbId());
            diaryEntry.setParentTmdbId(target.parentTmdbId());
            diaryEntry.setSeasonNumber(target.seasonNumber());
            diaryEntry.setEpisodeNumber(target.episodeNumber());
            diaryEntry.setEntryType(entryType);
            diaryEntry.applySnapshot(snapshot);
            diaryEntry.setBody(body == null ? "" : body);
            diaryEntry.setScore(request.rating());
            diaryEntry.setWatchedOn(effectiveWatchDate);
            diaryEntry.setRewatch(rewatch);
            diaryEntry = reviewRepository.saveAndFlush(diaryEntry);
        }

        PersonalStateDto personal = personalStateService.get(userId, target);
        ReviewDto diaryDto = null;
        if (diaryEntry != null) {
            diaryDto = ReviewService.toDto(diaryEntry, userId);
            diaryDto.setLiked(personal.isFavorite());
        }
        return new LogResponseDto(MediaTargetDto.from(target), snapshot, personal,
                diaryDto, entryType, mark.removedFromWatchlist());
    }

    private static String normalizeBody(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
