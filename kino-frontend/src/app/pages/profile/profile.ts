import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Placeholder account page. The real profile content (watchlist, favorites,
 * ratings, reviews) arrives with W19-W20; W11-W12 only proves the guarded route.
 */
@Component({
  selector: 'app-profile',
  imports: [RouterLink],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  private readonly auth = inject(AuthService);

  readonly user = this.auth.user;
}
