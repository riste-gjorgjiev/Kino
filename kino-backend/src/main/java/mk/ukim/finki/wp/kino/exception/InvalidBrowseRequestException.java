package mk.ukim.finki.wp.kino.exception;

/** A media-specific browse rule which needs the movie/TV context. */
public class InvalidBrowseRequestException extends RuntimeException {
    private final String field;

    public InvalidBrowseRequestException(String field, String message) {
        super(message);
        this.field = field;
    }

    public String getField() {
        return field;
    }
}
