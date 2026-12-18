package mk.ukim.finki.wp.kino.profile;

import mk.ukim.finki.wp.kino.dto.api.ProfileSummaryDto;
import mk.ukim.finki.wp.kino.user.repository.FavoriteItemRepository;
import mk.ukim.finki.wp.kino.user.repository.RatingRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.WatchlistItemRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The caller's own activity counts, for the private profile page. */
@Service
public class ProfileService {

    private final WatchlistItemRepository watchlist;
    private final FavoriteItemRepository favorites;
    private final RatingRepository ratings;
    private final ReviewRepository reviews;

    public ProfileService(WatchlistItemRepository watchlist,
                          FavoriteItemRepository favorites,
                          RatingRepository ratings,
                          ReviewRepository reviews) {
        this.watchlist = watchlist;
        this.favorites = favorites;
        this.ratings = ratings;
        this.reviews = reviews;
    }

    @Transactional(readOnly = true)
    public ProfileSummaryDto summary(Long userId) {
        return new ProfileSummaryDto(
                watchlist.countByUserId(userId),
                favorites.countByUserId(userId),
                ratings.countByUserId(userId),
                reviews.countByUserId(userId),
                ratings.averageScoreForUser(userId));
    }
}
