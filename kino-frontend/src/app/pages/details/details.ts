import {Component, OnDestroy, OnInit} from '@angular/core';
import {RouterLink} from '@angular/router';
import {MediaDetailsDto} from '../../core/models/media-details-dto';
import {ActivatedRoute, NavigationEnd, Router} from '@angular/router';
import {KinoApiService} from '../../kino-api.service';
import {filter, Subscription} from 'rxjs';
import {VideoSectionComponent} from '../../shared/video-section/video-section.component';
import {TrailerModalComponent} from '../../shared/trailer-modal/trailer-modal.component';
import {MediaCarouselComponent} from '../../shared/media-carousel/media-carousel.component';
import {KeywordSectionComponent} from '../../shared/keyword-section/keyword-section.component';
import {SeasonEpisodeGuideComponent} from '../../shared/season-episode-guide/season-episode-guide.component';
import {WatchlistButtonComponent} from '../../shared/watchlist-button/watchlist-button.component';
import {FavoriteButtonComponent} from '../../shared/favorite-button/favorite-button.component';
import {StarRatingComponent} from '../../shared/star-rating/star-rating.component';
import {ReviewSectionComponent} from '../../shared/review-section/review-section.component';

@Component({
  selector: 'app-details',
  standalone: true,
  imports: [RouterLink, VideoSectionComponent, TrailerModalComponent, MediaCarouselComponent, KeywordSectionComponent, SeasonEpisodeGuideComponent, WatchlistButtonComponent, FavoriteButtonComponent, StarRatingComponent, ReviewSectionComponent],
  templateUrl: './details.html',
  styleUrl: './details.css',
})
export class Details implements OnInit, OnDestroy{
  data?: MediaDetailsDto;
  loading = true;
  error = '';
  selectedVideoKey: string | null = null;

  private sub = new Subscription();

  constructor(private route: ActivatedRoute, private router: Router, private api: KinoApiService) {}

  ngOnInit() {
    this.sub.add(this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => this.load())
    );
    this.load()
  }

  ngOnDestroy() {
    this.sub.unsubscribe();
  }

  onPlayVideo(key: string) {
    this.selectedVideoKey = key;
  }

  onCloseModal() {
    this.selectedVideoKey = null;
  }

  load() {
    const id = Number(this.route.snapshot.paramMap.get('id'))
    const isMovie = this.router.url.startsWith('/movies');

    if (!id){
      this.error = 'Invalid ID'
      return;
    }
    this.loading = true;
    this.error = '';
    this.data = undefined;

    const req = isMovie ? this.api.detailsMovie(id) : this.api.detailsTv(id);

    this.sub.add(
      req.subscribe({
        next: res => {
          this.data = res;
          this.loading = false;
        },
        error: err => {
          console.error(err)
          this.error = 'Failed to load details'
          this.loading = false;
        },
      })
    );
  }
}


