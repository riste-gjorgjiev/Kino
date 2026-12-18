import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Login } from './login';
import { environment } from '../../../../environments/environment';

function token(): string {
  const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `h.${payload}.s`;
}

describe('Login page', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('does not submit an invalid form and shows field hints', () => {
    const fixture = TestBed.createComponent(Login);
    const component = fixture.componentInstance;
    component.form.controls.email.setValue('not-an-email');
    component.form.controls.password.setValue('');

    component.submit();
    fixture.detectChanges();

    expect(component.form.controls.email.touched).toBe(true);
    http.expectNone(`${environment.apiUrl}/auth/login`);
    const hints = fixture.nativeElement.querySelectorAll('.auth-hint');
    expect(Array.from(hints).map((hint) => (hint as HTMLElement).textContent)).toContain('Password is required.');
  });

  it('shows the backend message when credentials are rejected', () => {
    const fixture = TestBed.createComponent(Login);
    const component = fixture.componentInstance;
    component.form.setValue({ email: 'a@b.c', password: 'password123' });

    component.submit();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush(
      { status: 401, message: 'Invalid email or password', path: '/api/auth/login' },
      { status: 401, statusText: 'Unauthorized' },
    );
    fixture.detectChanges();

    expect(component.error()).toBe('Invalid email or password');
    const alert = fixture.nativeElement.querySelector('.auth-error');
    expect(alert.textContent).toContain('Invalid email or password');
  });

  it('returns to the original local URL after signing in', () => {
    const router = TestBed.inject(Router);
    Object.defineProperty(router, 'url', { configurable: true, value: '/login?returnUrl=%2Ffilms%3Fcategory%3Dtop-rated' });
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Login);
    const component = fixture.componentInstance;
    component.form.setValue({ email: 'a@b.c', password: 'password123' });

    component.submit();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush({
      accessToken: token(), refreshToken: 'r', expiresInSeconds: 900,
      refreshExpiresInSeconds: 1,
      user: { id: 1, email: 'a@b.c', displayName: 'A', role: 'USER', createdAt: '2026-01-01T00:00:00Z' },
    });

    expect(navigate).toHaveBeenCalledWith('/films?category=top-rated');
  });

  it('signs in successfully and clears the error state', () => {
    const fixture = TestBed.createComponent(Login);
    const component = fixture.componentInstance;
    component.form.setValue({ email: 'a@b.c', password: 'password123' });

    component.submit();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush({
      accessToken: 'a.b.c',
      refreshToken: 'r',
      expiresInSeconds: 900,
      refreshExpiresInSeconds: 1,
      user: { id: 1, email: 'a@b.c', displayName: 'A', role: 'USER', createdAt: '2026-01-01T00:00:00Z' },
    });

    expect(component.error()).toBe('');
    expect(component.submitting()).toBe(false);
  });
});
