import {
  Component,
  ElementRef,
  Input,
  OnChanges,
  QueryList,
  SimpleChanges,
  ViewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MediaDetailsDto } from '../../core/models/media-details-dto';
import { KeywordDto } from '../../core/models/keyword-dto';

type MetadataTab = 'cast' | 'crew' | 'details' | 'genres';

interface CastListItem {
  id: number;
  name: string;
  character: string | null;
}

interface CrewListItem {
  id: number;
  name: string;
  secondary: string;
}

interface CrewGroupListItem {
  role: string;
  members: CrewListItem[];
}

let nextInstanceId = 0;

/** Compact, accessible credits and metadata for the media details page. */
@Component({
  selector: 'app-detail-metadata-tabs',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './detail-metadata-tabs.component.html',
  styleUrl: './detail-metadata-tabs.component.css',
})
export class DetailMetadataTabsComponent implements OnChanges {
  @Input({ required: true }) media!: MediaDetailsDto;

  @ViewChildren('tabButton') private tabButtons?: QueryList<ElementRef<HTMLButtonElement>>;

  readonly tabs: ReadonlyArray<{ id: MetadataTab; label: string }> = [
    { id: 'cast', label: 'CAST' },
    { id: 'crew', label: 'CREW' },
    { id: 'details', label: 'DETAILS' },
    { id: 'genres', label: 'GENRES' },
  ];
  readonly castPreviewSize = 12;

  activeTab: MetadataTab = 'cast';
  showAllCast = false;

  private readonly instanceId = ++nextInstanceId;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['media']) {
      this.activeTab = 'cast';
      this.showAllCast = false;
    }
  }

  get cast(): CastListItem[] {
    return (this.media?.cast ?? []).flatMap(person => {
      if (person.id == null || !person.name?.trim()) return [];
      return [{
        id: person.id,
        name: person.name.trim(),
        character: person.character?.trim() || null,
      }];
    });
  }

  get visibleCast(): CastListItem[] {
    const cast = this.cast;
    return this.showAllCast ? cast : cast.slice(0, this.castPreviewSize);
  }

  get crewGroups(): CrewGroupListItem[] {
    return (this.media?.crew ?? []).flatMap(group => {
      const members = (group.members ?? []).flatMap(member => {
        if (member.id == null || !member.name?.trim()) return [];
        const secondary = [member.job?.trim(), member.department?.trim()]
          .filter((value): value is string => Boolean(value))
          .join(' · ');
        return [{ id: member.id, name: member.name.trim(), secondary }];
      });
      return members.length
        ? [{ role: group.role?.trim() || 'Crew', members }]
        : [];
    });
  }

  get genres(): string[] {
    return (this.media?.genres ?? [])
      .map(genre => genre?.trim())
      .filter((genre): genre is string => Boolean(genre));
  }

  get keywords(): KeywordDto[] {
    return (this.media?.keywords ?? []).flatMap(keyword => {
      const name = keyword?.name?.trim();
      return name ? [{ ...keyword, name }] : [];
    });
  }

  get runtimeLabel(): string | null {
    const runtime = this.media?.runtimeMinutes;
    if (runtime == null || !Number.isFinite(runtime) || runtime < 0) return null;

    const totalMinutes = Math.floor(runtime);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const value = hours > 0
      ? `${hours}h${minutes ? ` ${minutes}m` : ''}`
      : `${minutes}m`;
    return this.media.mediaType === 'TV' ? `${value}/episode` : value;
  }

  get statusLabel(): string {
    return this.media?.status?.trim() || 'Not available';
  }

  get originalLanguageLabel(): string {
    return this.media?.originalLanguage?.trim() || 'Not available';
  }

  get spokenLanguagesLabel(): string {
    return this.listLabel(this.media?.spokenLanguages);
  }

  get productionCountriesLabel(): string {
    return this.listLabel(this.media?.productionCountries);
  }

  get imdbUrl(): string | null {
    const imdbId = this.media?.imdbId?.trim();
    return imdbId ? `https://www.imdb.com/title/${encodeURIComponent(imdbId)}` : null;
  }

  get tmdbUrl(): string {
    const mediaType = this.media.mediaType === 'TV' ? 'tv' : 'movie';
    return `https://www.themoviedb.org/${mediaType}/${this.media.id}`;
  }

  tabId(tab: MetadataTab): string {
    return `detail-metadata-${this.instanceId}-${tab}-tab`;
  }

  panelId(tab: MetadataTab): string {
    return `detail-metadata-${this.instanceId}-${tab}-panel`;
  }

  get castListId(): string {
    return `${this.panelId('cast')}-list`;
  }

  get genresTitleId(): string {
    return `${this.panelId('genres')}-title`;
  }

  get keywordsTitleId(): string {
    return `${this.panelId('genres')}-keywords-title`;
  }

  selectTab(tab: MetadataTab): void {
    this.activeTab = tab;
  }

  onTabKeydown(event: KeyboardEvent, index: number): void {
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (index + 1) % this.tabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (index - 1 + this.tabs.length) % this.tabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = this.tabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    this.selectTab(this.tabs[nextIndex].id);
    this.tabButtons?.get(nextIndex)?.nativeElement.focus();
  }

  toggleCast(): void {
    this.showAllCast = !this.showAllCast;
  }

  private listLabel(values: string[] | undefined): string {
    const label = (values ?? [])
      .map(value => value?.trim())
      .filter((value): value is string => Boolean(value))
      .join(', ');
    return label || 'Not available';
  }
}
