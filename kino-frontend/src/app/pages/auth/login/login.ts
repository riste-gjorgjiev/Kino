import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { describeError } from '../../../core/forms/describe-error';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';
import { sanitizeReturnUrl } from '../../../core/auth/return-url';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, BrandLogoComponent],
  templateUrl: './login.html',
})
export class Login {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(320)]],
    password: ['', [Validators.required, Validators.maxLength(72)]],
  });

  readonly submitting = signal(false);
  readonly error = signal('');

  submit(): void {
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => {
        this.submitting.set(false);
        void this.router.navigateByUrl(this.returnUrl());
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.error.set(describeError(error, 'Sign in failed. Check your email and password.'));
      },
    });
  }

  returnUrl(): string {
    const requested = this.router.parseUrl(this.router.url).queryParamMap.get('returnUrl');
    return sanitizeReturnUrl(requested);
  }
}
