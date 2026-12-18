import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { GuestLandingComponent } from './guest-landing/guest-landing';
import { MemberHomeComponent } from './member-home/member-home';

@Component({
  selector: 'app-home',
  imports: [GuestLandingComponent, MemberHomeComponent],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly auth = inject(AuthService);
  protected readonly user = this.auth.user;
  protected readonly isAuthenticated = this.auth.isAuthenticated;
  protected readonly activeUser = computed(() => this.isAuthenticated() ? this.user() : null);
}
