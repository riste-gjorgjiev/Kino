import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { VideoDto } from '../../core/models/video-dto';
import { VideoCardComponent } from '../video-card/video-card.component';
import { CarouselScrollbarComponent } from '../carousel-scrollbar/carousel-scrollbar.component';

@Component({
  selector: 'app-video-section',
  standalone: true,
  imports: [VideoCardComponent, CarouselScrollbarComponent],
  templateUrl: './video-section.component.html',
  styleUrl: './video-section.component.css'
})
export class VideoSectionComponent {
  @Input({ required: true }) videos: VideoDto[] = [];
  @Output() playVideo = new EventEmitter<string>();

  @ViewChild('videoGallery') videoGallery?: ElementRef<HTMLDivElement>;

  onPlayVideo(key: string) {
    this.playVideo.emit(key);
  }

  scrollLeft(): void {
    this.videoGallery?.nativeElement.scrollBy({ left: -320, behavior: 'smooth' });
  }

  scrollRight(): void {
    this.videoGallery?.nativeElement.scrollBy({ left: 320, behavior: 'smooth' });
  }
}
