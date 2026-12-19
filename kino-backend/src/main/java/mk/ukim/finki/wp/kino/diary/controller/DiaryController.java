package mk.ukim.finki.wp.kino.diary.controller;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.PagedResponseDto;
import mk.ukim.finki.wp.kino.diary.DiaryService;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.user.security.KinoUserPrincipal;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/diary")
public class DiaryController {
    private final DiaryService diaryService;

    public DiaryController(DiaryService diaryService) {
        this.diaryService = diaryService;
    }

    @GetMapping
    public ResponseEntity<PagedResponseDto<ReviewDto>> list(
            @AuthenticationPrincipal KinoUserPrincipal principal,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(required = false) @Min(1) @Max(9999) Integer year,
            @RequestParam(required = false) MediaItemType mediaType) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(diaryService.list(principal.getId(), page, year, mediaType));
    }
}
