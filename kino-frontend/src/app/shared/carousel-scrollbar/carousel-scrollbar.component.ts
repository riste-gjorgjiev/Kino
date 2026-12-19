import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';

let nextCarouselId = 0;

/** A visible, pointer- and keyboard-accessible scrollbar for a horizontal scroller. */
@Component({
  selector: 'app-carousel-scrollbar',
  templateUrl: './carousel-scrollbar.component.html',
  styleUrl: './carousel-scrollbar.component.css',
})
export class CarouselScrollbarComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) target!: HTMLElement;
  @Input() label = 'Carousel';

  @ViewChild('track', { static: true }) private track!: ElementRef<HTMLElement>;
  @ViewChild('thumb', { static: true }) private thumb!: ElementRef<HTMLElement>;

  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly zone = inject(NgZone);
  private readonly generatedId = `kino-carousel-${++nextCarouselId}`;
  private resizeObserver?: ResizeObserver;
  private mutationObserver?: MutationObserver;
  private dragStartX = 0;
  private dragStartScroll = 0;
  private destroyed = false;
  private scrollFrame: number | null = null;

  readonly visible = signal(false);
  readonly dragging = signal(false);
  readonly thumbWidth = signal(0);
  readonly thumbOffset = signal(0);
  readonly maxScroll = signal(0);
  readonly scrollValue = signal(0);

  get ariaControls(): string {
    return this.target?.id || this.generatedId;
  }

  ngAfterViewInit(): void {
    if (!this.target) return;
    if (!this.target.id) this.target.id = this.generatedId;

    this.zone.runOutsideAngular(() => {
      this.target.addEventListener('scroll', this.onScroll, { passive: true });
      window.addEventListener('resize', this.refresh);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(this.refresh);
        this.resizeObserver.observe(this.target);
      }
      if (typeof MutationObserver !== 'undefined') {
        this.mutationObserver = new MutationObserver(this.refresh);
        this.mutationObserver.observe(this.target, { childList: true, subtree: true });
      }
    });

    this.refresh();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.scrollFrame !== null) cancelAnimationFrame(this.scrollFrame);
    this.target?.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.refresh);
    this.resizeObserver?.disconnect();
    this.mutationObserver?.disconnect();
  }

  /** Keep touch scrolling smooth by repainting the thumb at most once per frame. */
  private readonly onScroll = (): void => {
    if (this.destroyed || this.scrollFrame !== null) return;
    this.scrollFrame = requestAnimationFrame(() => {
      this.scrollFrame = null;
      if (this.destroyed) return;
      this.zone.run(() => this.updateThumb());
    });
  };

  /** Recalculate after content or viewport size changes. */
  readonly refresh = (): void => {
    if (this.destroyed) return;
    this.zone.run(() => this.update());
  };

  private update(): void {
    const maxScroll = Math.max(0, this.target.scrollWidth - this.target.clientWidth);
    const hostWidth = this.host.nativeElement.clientWidth;
    const visible = maxScroll > 1 && hostWidth > 0;

    this.maxScroll.set(maxScroll);
    this.visible.set(visible);
    if (!visible) {
      this.thumbWidth.set(0);
      this.thumbOffset.set(0);
      this.scrollValue.set(0);
      return;
    }

    const proportionalWidth = hostWidth * (this.target.clientWidth / this.target.scrollWidth);
    this.thumbWidth.set(Math.min(hostWidth, Math.max(32, proportionalWidth)));
    this.updateThumb();
  }

  private updateThumb(): void {
    const maxScroll = this.maxScroll();
    const value = Math.min(maxScroll, Math.max(0, this.target.scrollLeft));
    const availableOffset = Math.max(0, this.host.nativeElement.clientWidth - this.thumbWidth());

    this.scrollValue.set(value);
    this.thumbOffset.set(maxScroll > 0 ? (value / maxScroll) * availableOffset : 0);
  }

  onKeyDown(event: KeyboardEvent): void {
    if (!this.visible()) return;

    const maxScroll = this.maxScroll();
    const current = this.target.scrollLeft;
    let next: number | null = null;
    switch (event.key) {
      case 'ArrowLeft': next = current - 300; break;
      case 'ArrowRight': next = current + 300; break;
      case 'PageUp': next = current - this.target.clientWidth; break;
      case 'PageDown': next = current + this.target.clientWidth; break;
      case 'Home': next = 0; break;
      case 'End': next = maxScroll; break;
    }
    if (next === null) return;

    event.preventDefault();
    this.target.scrollTo({
      left: Math.min(maxScroll, Math.max(0, next)),
      behavior: 'smooth',
    });
  }

  onPointerDown(event: PointerEvent): void {
    if (!this.visible() || event.button !== 0) return;

    if (this.thumb.nativeElement.contains(event.target as Node)) {
      event.preventDefault();
      event.stopPropagation();
      this.dragging.set(true);
      this.dragStartX = event.clientX;
      this.dragStartScroll = this.target.scrollLeft;
      this.track.nativeElement.setPointerCapture(event.pointerId);
      return;
    }

    const bounds = this.track.nativeElement.getBoundingClientRect();
    const available = Math.max(1, bounds.width - this.thumbWidth());
    const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left - this.thumbWidth() / 2) / available));
    this.target.scrollTo({ left: ratio * this.maxScroll(), behavior: 'smooth' });
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.dragging()) return;
    event.preventDefault();

    const bounds = this.track.nativeElement.getBoundingClientRect();
    const available = Math.max(1, bounds.width - this.thumbWidth());
    const delta = event.clientX - this.dragStartX;
    const next = this.dragStartScroll + (delta / available) * this.maxScroll();
    this.target.scrollLeft = Math.min(this.maxScroll(), Math.max(0, next));
    this.updateThumb();
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.dragging()) return;
    this.dragging.set(false);
    if (this.track.nativeElement.hasPointerCapture(event.pointerId)) {
      this.track.nativeElement.releasePointerCapture(event.pointerId);
    }
  }
}
