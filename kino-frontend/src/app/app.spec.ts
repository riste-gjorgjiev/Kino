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
    expect(text).toContain('Sign in');
    expect(fixture.nativeElement.querySelector('.account a[href="/login"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.account-dropdown')).toBeNull();
  });

  it('shows the account menu when signed in', () => {
    TokenStorage.save(validToken(), 'r', user);

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.account-dropdown')).not.toBeNull();
    expect(element.querySelector('.account-btn')?.textContent).toContain('Riste');
    expect(element.querySelector('a[href="/profile"]')).not.toBeNull();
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
    expect((fixture.nativeElement.textContent as string)).toContain('Sign in');
  });
});
