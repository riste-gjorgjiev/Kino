import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Register } from './register';
import { environment } from '../../../../environments/environment';

describe('Register page', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Register],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('rejects a short password before calling the API', () => {
    const fixture = TestBed.createComponent(Register);
    const component = fixture.componentInstance;
    component.form.setValue({ displayName: 'Riste', email: 'a@b.c', password: 'short' });

    component.submit();
    fixture.detectChanges();

    http.expectNone(`${environment.apiUrl}/auth/register`);
    expect(fixture.nativeElement.textContent).toContain('At least 8 characters.');
  });

  it('shows a 409 conflict message from the backend', () => {
    const fixture = TestBed.createComponent(Register);
    const component = fixture.componentInstance;
    component.form.setValue({ displayName: 'Riste', email: 'a@b.c', password: 'password123' });

    component.submit();
    http.expectOne(`${environment.apiUrl}/auth/register`).flush(
      { status: 409, message: 'An account with this email already exists', path: '/api/auth/register' },
      { status: 409, statusText: 'Conflict' },
    );

    expect(component.error()).toBe('An account with this email already exists');
  });

  it('surfaces field errors provided by validation', () => {
    const fixture = TestBed.createComponent(Register);
    const component = fixture.componentInstance;
    component.form.setValue({ displayName: 'Riste', email: 'a@b.c', password: 'password123' });

    component.submit();
    http.expectOne(`${environment.apiUrl}/auth/register`).flush(
      { status: 400, message: 'Validation failed', fieldErrors: [{ field: 'email', message: 'must be a valid email' }] },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(component.error()).toBe('email: must be a valid email');
  });

  it('registers and stores the session', () => {
    const fixture = TestBed.createComponent(Register);
    const component = fixture.componentInstance;
    component.form.setValue({ displayName: 'Riste', email: 'a@b.c', password: 'password123' });

    component.submit();
    http.expectOne(`${environment.apiUrl}/auth/register`).flush({
      accessToken: 'a.b.c',
      refreshToken: 'r',
      expiresInSeconds: 900,
      refreshExpiresInSeconds: 1,
      user: { id: 1, email: 'a@b.c', displayName: 'Riste', role: 'USER', createdAt: '2026-01-01T00:00:00Z' },
    });

    expect(localStorage.getItem('kino.auth.refreshToken')).toBe('r');
    expect(component.submitting()).toBe(false);
  });
});
