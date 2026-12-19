import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MediaItemType, WatchlistEntryDto } from '../../core/models/watchlist.models';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { MediaCardComponent } from '../media-card/media-card.component';
import { storedDetailLink, storedDetailQueryParams, storedMediaCard, storedTarget } from '../../core/models/stored-media.models';

const TYPE_LABELS: Record<MediaItemType, string> = {
  MOVIE: 'Film',
  TV: 'TV',
  EPISODE: 'Episode',
};

/**
 * One saved row on the watchlist page. Unlike {@link MediaCardComponent} it can
 * represent an episode and carries a remove action.
 */
@Component({
  selector: 'app-watchlist-card',
  standalone: true,
  imports: [MediaCardComponent],
  templateUrl: './watchlist-card.component.html',
  styleUrl: './watchlist-card.component.css',
})
export class WatchlistCardComponent {
  @Input({ required: true }) entry!: WatchlistEntryDto;
  /** True while this row's removal is in flight. */
  @Input() removing = false;
  @Input() error = '';
  @Input() removable = true;
  @Input() removeLabel = '';

  @Output() removed = new EventEmitter<WatchlistEntryDto>();

  get mediaItem(): MediaCardDto {
    return storedMediaCard(this.entry);
  }

  get target() {
    return storedTarget(this.entry);
  }

  getRemoveLabel(): string {
    return this.removeLabel || `Remove ${this.getTitle()} from watchlist`;
  }

  /** Episodes open their parent show; everything else opens its own details page. */
  getLink(): any[] {
    return storedDetailLink(this.entry);
  }

  getQueryParams(): Record<string, number> {
    return storedDetailQueryParams(this.entry);
  }

  getTitle(): string {
    return this.entry.title || 'Unknown Title';
  }

  getTypeLabel(): string {
    return TYPE_LABELS[this.entry.itemType] ?? this.entry.itemType;
  }

  /** Episode codes like "S1 E2", or null for movies and shows. */
  getEpisodeCode(): string | null {
    const { seasonNumber, episodeNumber } = this.entry;
    if (seasonNumber == null || episodeNumber == null) return null;
    return `S${seasonNumber} E${episodeNumber}`;
  }

  getRating(): string | null {
    return this.entry.rating?.toFixed(1) ?? null;
  }

  getYear(): string | null {
    return this.entry.releaseDate?.slice(0, 4) || null;
  }

  /** Release date when known, otherwise when it was saved. */
  getDateLabel(): string {
    const date = this.entry.releaseDate || this.entry.addedAt;
    if (!date) return '';
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return date.slice(0, 4);
    return `${this.entry.releaseDate ? 'Released' : 'Added'} ${parsed.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })}`;
  }
}
