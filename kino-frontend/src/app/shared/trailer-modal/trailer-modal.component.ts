import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

@Component({
  selector: 'app-trailer-modal',
  standalone: true,
  imports: [],
  templateUrl: './trailer-modal.component.html',
  styleUrl: './trailer-modal.component.css'
})
export class TrailerModalComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) videoKey: string | null = null;
  @Output() close = new EventEmitter<void>();

  @ViewChild('dialog') private dialog?: ElementRef<HTMLElement>;
  @ViewChild('closeButton') private closeButton?: ElementRef<HTMLButtonElement>;

  private previousFocus: HTMLElement | null = null;
  private previousOverflow = '';
  private openState = false;

  constructor(private sanitizer: DomSanitizer) {}

  get iframeSrc(): SafeResourceUrl | null {
    if (!this.videoKey) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${this.videoKey}?autoplay=1`
    );
  }

  ngOnChanges(changes: SimpleChanges): void {
    const change = changes['videoKey'];
    if (!change || change.firstChange && !this.videoKey) return;
    if (this.videoKey && !change.previousValue) this.open();
    if (!this.videoKey && change.previousValue) this.restore();
  }

  ngOnDestroy(): void {
    this.restore();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.videoKey) this.close.emit();
  }

  @HostListener('document:keydown.tab', ['$event'])
  onTab(event: Event): void {
    const keyboard = event as KeyboardEvent;
    if (!this.videoKey || !this.dialog) return;
    const focusable = Array.from(this.dialog.nativeElement.querySelectorAll<HTMLElement>(
      'button:not([disabled]), iframe, a[href], [tabindex]:not([tabindex="-1"])',
    ));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (keyboard.shiftKey && document.activeElement === first) {
      keyboard.preventDefault();
      last.focus();
    } else if (!keyboard.shiftKey && document.activeElement === last) {
      keyboard.preventDefault();
      first.focus();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.close.emit();
    }
  }

  private open(): void {
    this.openState = true;
    this.previousFocus = document.activeElement as HTMLElement | null;
    this.previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setTimeout(() => this.closeButton?.nativeElement.focus());
  }

  private restore(): void {
    if (!this.openState) return;
    this.openState = false;
    document.body.style.overflow = this.previousOverflow;
    this.previousFocus?.focus();
    this.previousFocus = null;
    this.previousOverflow = '';
  }
}
