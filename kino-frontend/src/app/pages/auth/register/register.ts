import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { describeError } from '../../../core/forms/describe-error';
import { BrandLogoComponent } from '../../../shared/components/brand-logo/brand-logo.component';
import { sanitizeReturnUrl } from '../../../core/auth/return-url';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, BrandLogoComponent],
  templateUrl: './register.html',
})
export class Register {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly form = this.fb.group({
    displayName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(320)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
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
    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => {
        this.submitting.set(false);
        void this.router.navigateByUrl(this.returnUrl());
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.error.set(describeError(error, 'Registration failed. Please try again.'));
      },
    });
  }

  returnUrl(): string {
    const requested = this.router.parseUrl(this.router.url).queryParamMap.get('returnUrl');
    return sanitizeReturnUrl(requested);
  }
}
