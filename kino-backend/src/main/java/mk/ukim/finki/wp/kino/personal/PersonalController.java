package mk.ukim.finki.wp.kino.personal;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaTargetDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalContextDto;
import mk.ukim.finki.wp.kino.media.MediaTarget;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/personal")
public class PersonalController {
    private final PersonalStateService personalStateService;
    private final MediaSnapshotService snapshotService;

    public PersonalController(PersonalStateService personalStateService, MediaSnapshotService snapshotService) {
        this.personalStateService = personalStateService;
        this.snapshotService = snapshotService;
    }

    @GetMapping
    public PersonalContextDto get(@AuthenticationPrincipal KinoUserPrincipal principal,
                                  @RequestParam MediaItemType mediaType,
                                  @RequestParam @Positive long tmdbId,
                                  @RequestParam(required = false) @Min(0) Integer seasonNumber,
                                  @RequestParam(required = false) @Min(1) Integer episodeNumber) {
        MediaTarget target = MediaTarget.of(mediaType, tmdbId, seasonNumber, episodeNumber);
        MediaSnapshotDto snapshot = snapshotService.resolve(mediaType, tmdbId, seasonNumber, episodeNumber);
        return new PersonalContextDto(MediaTargetDto.from(target), snapshot,
                personalStateService.get(principal.getId(), target));
    }
}
