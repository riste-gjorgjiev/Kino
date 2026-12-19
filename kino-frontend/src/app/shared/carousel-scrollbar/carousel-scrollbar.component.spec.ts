import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CarouselScrollbarComponent } from './carousel-scrollbar.component';

describe('CarouselScrollbarComponent', () => {
  let fixture: ComponentFixture<CarouselScrollbarComponent>;
  let component: CarouselScrollbarComponent;
  let target: HTMLDivElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [CarouselScrollbarComponent] }).compileComponents();
    target = document.createElement('div');
    document.body.appendChild(target);
    fixture = TestBed.createComponent(CarouselScrollbarComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('target', target);
    fixture.componentRef.setInput('label', 'Test titles');
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    target.remove();
  });

  function size(scrollWidth: number, clientWidth: number, hostWidth = 400): void {
    Object.defineProperty(target, 'scrollWidth', { configurable: true, value: scrollWidth });
    Object.defineProperty(target, 'clientWidth', { configurable: true, value: clientWidth });
    Object.defineProperty(fixture.nativeElement, 'clientWidth', { configurable: true, value: hostWidth });
    component.refresh();
    fixture.detectChanges();
  }

  it('shows a proportional thumb and synchronizes scrolling and keyboard controls', async () => {
    size(1000, 400);

    const track = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.carousel-scrollbar')!;
    const thumb = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.carousel-scrollbar-thumb')!;
    expect(component.visible()).toBe(true);
    expect(component.maxScroll()).toBe(600);
    expect(thumb.style.width).toBe('160px');
    expect(track.getAttribute('role')).toBe('scrollbar');
    expect(track.getAttribute('aria-label')).toBe('Test titles scrollbar');

    target.scrollLeft = 300;
    target.dispatchEvent(new Event('scroll'));
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    fixture.detectChanges();
    expect(thumb.style.transform).toBe('translateX(120px)');
    expect(track.getAttribute('aria-valuenow')).toBe('300');

    target.scrollTo = vi.fn();
    track.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(target.scrollTo).toHaveBeenCalledWith({ left: 600, behavior: 'smooth' });
  });

  it('hides the track when all content fits', () => {
    size(400, 400);

    expect(component.visible()).toBe(false);
    expect(fixture.nativeElement.querySelector('.carousel-scrollbar').classList.contains('is-visible')).toBe(false);
    expect(fixture.nativeElement.querySelector('.carousel-scrollbar').getAttribute('role')).toBeNull();
  });
});
