import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { PersonalTarget } from '../../core/models/personal.models';
import { MediaSnapshot } from '../../core/models/watchlist.models';
import { MediaPosterCardComponent } from '../media-poster-card/media-poster-card.component';

/** Backwards-compatible metadata/removal wrapper around the S5 poster primitive. */
@Component({
  selector: 'app-media-card',
  standalone: true,
  imports: [RouterLink, MediaPosterCardComponent],
  templateUrl: './media-card.component.html',
  styleUrl: './media-card.component.css',
})
export class MediaCardComponent {
  @Input({ required: true }) item!: MediaCardDto;
  /** Overrides the generated route for adapters such as saved episodes. */
  @Input() detailLink: any[] | null = null;
  @Input() target: PersonalTarget | null | undefined;
  @Input() snapshot: MediaSnapshot | null = null;
  @Input() quickActions = true;
  @Input() showType = false;
  @Input() showRating = true;
  @Input() typeLabel = '';
  @Input() episodeCode = '';
  @Input() subtitle = '';
  @Input() dateFormat: 'year' | 'monthYear' = 'year';
  @Input() removable = false;
  @Input() removing = false;
  @Input() removeLabel = 'Remove from watchlist';

  @Output() removed = new EventEmitter<void>();
  @Output() retryHydration = new EventEmitter<PersonalTarget>();

  getDetailLink(): any[] {
    if (this.detailLink) return this.detailLink;
    switch (this.item.mediaType) {
      case 'MOVIE': return ['/movies/details', this.item.id];
      case 'TV': return ['/tv/details', this.item.id];
      case 'PERSON': return ['/person', this.item.id];
    }
  }

  getDisplayTitle(): string {
    return this.item.title || 'Unknown Title';
  }

  getDisplayDate(): string {
    const value = this.item.date;
    if (!value) return '—';
    if (this.dateFormat === 'year' && /^\d{4}/.test(value)) return value.slice(0, 4);

    const parsed = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
    if (Number.isNaN(parsed.getTime())) return value.slice(0, 4) || '—';
    return parsed.toLocaleDateString('en-US', {
      year: 'numeric',
      month: this.dateFormat === 'monthYear' ? 'short' : undefined,
      timeZone: 'UTC',
    });
  }

  getDisplayRating(): string {
    return this.item.rating?.toFixed(1) || 'N/A';
  }

  getTypeLabel(): string {
    if (this.typeLabel) return this.typeLabel;
    switch (this.item.mediaType) {
      case 'MOVIE': return 'Film';
      case 'TV': return 'TV';
      case 'PERSON': return 'Person';
    }
  }
}
