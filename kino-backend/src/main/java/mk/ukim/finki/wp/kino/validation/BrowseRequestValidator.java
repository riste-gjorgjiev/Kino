package mk.ukim.finki.wp.kino.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import mk.ukim.finki.wp.kino.dto.api.BrowseRequest;

/** Validates relationships between canonical and legacy browse parameters. */
public class BrowseRequestValidator implements ConstraintValidator<ValidBrowseRequest, BrowseRequest> {

    @Override
    public boolean isValid(BrowseRequest request, ConstraintValidatorContext context) {
        if (request == null) {
            return true;
        }

        boolean valid = true;
        if (request.getYear() != null && request.getDecade() != null) {
            valid = violation(context, "decade", "year and decade are mutually exclusive") && valid;
        }
        if (request.getDecade() != null && request.getDecade() % 10 != 0) {
            valid = violation(context, "decade", "decade must start in 0 (for example 2020)") && valid;
        }
        if (request.getYearFrom() != null && request.getYearTo() != null
                && request.getYearFrom() > request.getYearTo()) {
            valid = violation(context, "yearTo", "yearTo must be greater than or equal to yearFrom") && valid;
        }
        if ((request.getYearFrom() != null || request.getYearTo() != null)
                && (request.getYear() != null || request.getDecade() != null)) {
            valid = violation(context, "yearFrom", "legacy year ranges cannot be combined with year or decade") && valid;
        }
        if (request.getPopularWindow() != null && request.getCategory() != null
                && (("popular".equals(request.getCategory()) && !"all_time".equals(request.getPopularWindow()))
                || ("trending".equals(request.getCategory()) && !"week".equals(request.getPopularWindow())))) {
            valid = violation(context, "category", "category conflicts with the explicit popularWindow") && valid;
        }
        if (("upcoming".equals(request.getCategory()) || "on-the-air".equals(request.getCategory()))
                && (request.getYear() != null || request.getDecade() != null
                || request.getYearFrom() != null || request.getYearTo() != null)) {
            valid = violation(context, "category", "date-feed categories cannot be combined with explicit dates") && valid;
        }
        if ("top-rated".equals(request.getCategory()) && request.getSortBy() != null
                && !isTopRatedSort(request)) {
            valid = violation(context, "category", "category=top-rated conflicts with the explicit sortBy") && valid;
        }
        if ("rating_desc".equals(request.getSortBy()) && request.getSortOrder() != null
                && "asc".equalsIgnoreCase(request.getSortOrder())) {
            valid = violation(context, "sortBy", "rating_desc conflicts with sortOrder=asc") && valid;
        }
        return valid;
    }

    private static boolean isTopRatedSort(BrowseRequest request) {
        String sort = request.getSortBy();
        if ("vote_average.desc".equals(sort) || "rating_desc".equals(sort)) {
            return true;
        }
        return "rating".equals(sort) && "desc".equalsIgnoreCase(request.getSortOrder());
    }

    private static boolean violation(ConstraintValidatorContext context, String field, String message) {
        context.disableDefaultConstraintViolation();
        context.buildConstraintViolationWithTemplate(message)
                .addPropertyNode(field)
                .addConstraintViolation();
        return false;
    }
}
