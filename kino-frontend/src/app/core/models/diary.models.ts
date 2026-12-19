import { MediaItemType } from './watchlist.models';

export type { DiaryEntryDto } from './log.models';

export interface DiaryListParams {
  page?: number;
  /** Four-digit watched year. Omit for all years. */
  year?: number | null;
  /** Exact entry target type, not the parent media type of an episode. */
  mediaType?: MediaItemType | null;
}
