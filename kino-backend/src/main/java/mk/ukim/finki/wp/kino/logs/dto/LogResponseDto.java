package mk.ukim.finki.wp.kino.logs.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.dto.api.MediaTargetDto;
import mk.ukim.finki.wp.kino.dto.api.PersonalStateDto;
import mk.ukim.finki.wp.kino.reviews.dto.ReviewDto;
import mk.ukim.finki.wp.kino.user.entity.ReviewEntryType;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class LogResponseDto {
    private MediaTargetDto target;
    private MediaSnapshotDto snapshot;
    private PersonalStateDto personal;
    private ReviewDto diaryEntry;
    private ReviewEntryType diaryEntryType;
    private boolean removedFromWatchlist;
}
