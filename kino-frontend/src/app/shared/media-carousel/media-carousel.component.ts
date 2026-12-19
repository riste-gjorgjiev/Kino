import { Component, DestroyRef, Input, OnChanges, ViewChild, ElementRef, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { MediaCardComponent } from '../media-card/media-card.component';
import { CarouselScrollbarComponent } from '../carousel-scrollbar/carousel-scrollbar.component';
import { PersonalService } from '../../core/personal/personal.service';
import { PersonalTarget, personalTargetForCard } from '../../core/models/personal.models';

@Component({
  selector: 'app-media-carousel',
  standalone: true,
  imports: [MediaCardComponent, CarouselScrollbarComponent],
  templateUrl: './media-carousel.component.html',
  styleUrl: './media-carousel.component.css'
})
export class MediaCarouselComponent implements OnChanges {
  @Input({ required: true }) title!: string;
  @Input({ required: true }) items: MediaCardDto[] = [];
  @Input() showRating = true;
  @ViewChild('carouselContainer') carouselContainer!: ElementRef<HTMLDivElement>;

  private readonly personal = inject(PersonalService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnChanges(): void {
    const targets = this.items
      .map(personalTargetForCard)
      .filter((target): target is PersonalTarget => target !== null);
    this.hydrate(targets);
  }

  retryHydration(target: PersonalTarget): void {
    this.hydrate([target]);
  }

  private hydrate(targets: PersonalTarget[]): void {
    this.personal.hydrateMany(targets)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  scrollLeft() {
    if (this.carouselContainer) {
      this.carouselContainer.nativeElement.scrollBy({
        left: -300,
        behavior: 'smooth'
      });
    }
  }

  scrollRight() {
    if (this.carouselContainer) {
      this.carouselContainer.nativeElement.scrollBy({
        left: 300,
        behavior: 'smooth'
      });
    }
  }

  @HostListener('keydown', ['$event'])
  onKeyDown(event: KeyboardEvent) {
    if (event.target === this.carouselContainer?.nativeElement) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.scrollLeft();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.scrollRight();
      }
    }
  }
}
