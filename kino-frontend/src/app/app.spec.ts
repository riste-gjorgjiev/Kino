import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { App } from './app';
import { TokenStorage } from './core/auth/token-storage';
import { UserDto } from './core/models/auth.models';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '1' } }, params: of({}) } }
      ]
    }).compileComponents();
  });

  afterEach(() => localStorage.clear());

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should have title Kino', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect((app as any).title()).toBe('Kino');
  });
});

const user: UserDto = { id: 1, email: 'a@b.c', displayName: 'Riste', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

function validToken(): string {
  const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `h.${payload}.s`;
}

describe('App navigation auth state', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  afterEach(() => localStorage.clear());

  it('shows Sign in and the Sign in tab when signed out', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Sign In');
    expect(fixture.nativeElement.querySelector('.account a[href="/login"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.account-dropdown')).toBeNull();
    expect(fixture.nativeElement.querySelector('nav.nav-overlay')).not.toBeNull();
  });

  it('shows the new public browse links and inline search to guests', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('a[href="/films"]')).not.toBeNull();
    expect(element.querySelector('a[href="/shows"]')).not.toBeNull();
    expect(element.querySelector('a[href="/lists"]')).not.toBeNull();
    expect(element.querySelector('a[href="/register"]')).not.toBeNull();
    expect(element.querySelector('app-search-autocomplete input[role="combobox"]')).not.toBeNull();
    expect(element.querySelector('.dropdown.group.relative:not(.account-dropdown)')).toBeNull();
  });

  it('shows the account menu when signed in', () => {
    TokenStorage.save(validToken(), 'r', user);

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.account-dropdown')).not.toBeNull();
    expect(element.querySelector('.account-btn')?.textContent).toContain('Riste');
    expect(element.querySelector('a[href="/profile"]')).not.toBeNull();
    expect(element.querySelector('nav.nav-overlay')).toBeNull();
  });

  it('enables the account Diary link and omits + LOG from member navigation', () => {
    TokenStorage.save(validToken(), 'r', user);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const diary = element.querySelector<HTMLAnchorElement>('a.diary-link');
    const log = [...element.querySelectorAll('button')].find(button => button.textContent?.includes('+ LOG'));

    expect(diary?.getAttribute('href')).toBe('/diary');
    expect(diary?.getAttribute('aria-disabled')).not.toBe('true');
    expect(log).toBeUndefined();
  });

  it('treats an expired stored session as signed out', () => {
    const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) - 60 }));
    TokenStorage.save(`h.${payload}.s`, '', user);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.account-dropdown')).toBeNull();
    expect((fixture.nativeElement.textContent as string)).toContain('Sign In');
  });

  it('hides the Watchlist link when signed out', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('a[href="/watchlist"]')).toBeNull();
  });

  it('shows the Watchlist link with the saved count when signed in', async () => {
    TokenStorage.save(validToken(), 'r', user);
    const http = TestBed.inject(HttpTestingController);

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('.watchlist-link')!;
    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toBe('/watchlist');
    // No badge until the count is known (and it is never zero).
    expect(link.querySelector('.nav-count')).toBeNull();

    http.expectOne('http://localhost:8080/api/watchlist/count').flush({ count: 7 });
    fixture.detectChanges();

    expect(link.querySelector('.nav-count')?.textContent?.trim()).toBe('7');
    expect(link.querySelector('.nav-count')?.getAttribute('aria-label')).toBe('7 saved titles');
  });

  it('signing out clears storage and returns home', async () => {
    TokenStorage.save(validToken(), 'r', user);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);

    (fixture.componentInstance as unknown as { signOut: () => void }).signOut();
    await fixture.whenStable();

    http.expectOne('http://localhost:8080/api/auth/logout').flush(null);
    expect(TokenStorage.accessToken).toBeNull();
    fixture.detectChanges();
    expect((fixture.nativeElement.textContent as string)).toContain('Sign In');
  });

  it('uses Home, Search, Log, Reviews and Sign In as guest bottom items', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const items = [...fixture.nativeElement.querySelectorAll('.bottom-nav-item')]
      .map((item: HTMLElement) => item.textContent?.trim());
    expect(items).toEqual(['Home', 'Search', 'Log', 'Reviews', 'Sign In']);
    expect(fixture.nativeElement.querySelector('.bottom-nav a[href="/watchlist"]')).toBeNull();
  });

  it('uses Home, Search, Log, Activity and Profile as member bottom items', () => {
    TokenStorage.save(validToken(), 'r', user);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('http://localhost:8080/api/watchlist/count').flush({ count: 3 });
    const items = [...fixture.nativeElement.querySelectorAll('.bottom-nav-item')]
      .map((item: HTMLElement) => item.textContent?.trim());
    expect(items).toEqual(['Home', 'Search', 'Log', 'Activity', 'Profile']);
    expect(fixture.nativeElement.querySelector('.bottom-nav a[href="/watchlist"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.account-dropdown a[href="/watchlist"]')).not.toBeNull();
  });

  it('opens the account menu by click, closes on Escape/outside and restores focus', () => {
    TokenStorage.save(validToken(), 'r', user);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('http://localhost:8080/api/watchlist/count').flush({ count: 0 });
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector<HTMLButtonElement>('.account-btn')!;
    const menu = element.querySelector<HTMLElement>('#account-navigation-menu')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.getAttribute('aria-controls')).toBe(menu.id);

    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(menu.getAttribute('aria-hidden')).toBe('false');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    fixture.detectChanges();
    document.body.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(menu.getAttribute('aria-hidden')).toBe('true');
  });
});
