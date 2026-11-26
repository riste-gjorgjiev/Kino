package mk.ukim.finki.wp.kino.exception;

/** Maps to HTTP 404 with the message as the error body. */
public class NotFoundException extends RuntimeException {

    public NotFoundException(String message) {
        super(message);
    }
}
