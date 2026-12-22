package com.schoolpay.exception;

import com.schoolpay.dto.ApiResponse;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.HashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class);

    private String getRequestId() {
        String id = MDC.get("requestId");
        return id != null ? id : "";
    }

    @ExceptionHandler(RateLimitExceededException.class)
    public ResponseEntity<ApiResponse<Void>> handleRateLimitExceeded(RateLimitExceededException ex) {
        return ResponseEntity.status(429)
                .body(ApiResponse.rateLimitExceeded(ex.getMessage()));
    }

    @ExceptionHandler(IllegalPaymentStateException.class)
    public ResponseEntity<Map<String, Object>> handleIllegalPaymentState(IllegalPaymentStateException ex) {
        Map<String, Object> body = new HashMap<>();
        body.put("error", "Conflict");
        body.put("message", ex.getMessage());
        body.put("requestId", getRequestId());
        return new ResponseEntity<>(body, HttpStatus.CONFLICT);
    }

    @ExceptionHandler(ConflictException.class)
    public ResponseEntity<Map<String, Object>> handleConflict(ConflictException ex) {
        Map<String, Object> body = new HashMap<>();
        body.put("error", "Conflict");
        body.put("message", ex.getMessage());
        body.put("requestId", getRequestId());
        return new ResponseEntity<>(body, HttpStatus.CONFLICT);
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<Map<String, Object>> handleResourceNotFound(ResourceNotFoundException ex) {
        Map<String, Object> body = new HashMap<>();
        body.put("error", "Not Found");
        body.put("message", ex.getMessage());
        body.put("requestId", getRequestId());
        return new ResponseEntity<>(body, HttpStatus.NOT_FOUND);
    }

    @ExceptionHandler(UnauthorizedException.class)
    public ResponseEntity<?> handleUnauthorized(UnauthorizedException ex) {
        if (ex.getMessage() != null && (
                ex.getMessage().contains("Too many") ||
                ex.getMessage().contains("temporarily locked"))) {
            return ResponseEntity.status(429)
                    .body(ApiResponse.rateLimitExceeded(ex.getMessage()));
        }
        Map<String, Object> body = new HashMap<>();
        body.put("error", "Unauthorized");
        body.put("message", ex.getMessage());
        body.put("requestId", getRequestId());
        return new ResponseEntity<>(body, HttpStatus.UNAUTHORIZED);
    }

    @ExceptionHandler(TenantAccessException.class)
    public ResponseEntity<Map<String, Object>> handleTenantAccess(TenantAccessException ex) {
        log.warn("CROSS_TENANT_ACCESS_ATTEMPT: {}", ex.getMessage());
        Map<String, Object> body = new HashMap<>();
        body.put("error", "Not Found");
        body.put("message", "Resource not found");
        body.put("requestId", getRequestId());
        return new ResponseEntity<>(body, HttpStatus.NOT_FOUND);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidationFailed(MethodArgumentNotValidException ex) {
        Map<String, Object> body = new HashMap<>();
        body.put("error", "Validation Failed");
        body.put("requestId", getRequestId());
        
        Map<String, String> fields = new HashMap<>();
        ex.getBindingResult().getAllErrors().forEach(error -> {
            if (error instanceof FieldError fieldError) {
                fields.put(fieldError.getField(), fieldError.getDefaultMessage());
            } else {
                fields.put(error.getObjectName(), error.getDefaultMessage());
            }
        });
        body.put("fields", fields);
        return new ResponseEntity<>(body, HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler({org.springframework.http.converter.HttpMessageNotReadableException.class,
            org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class})
    public ResponseEntity<ApiResponse<Void>> unreadableRequest(Exception ex) {
        return ResponseEntity.badRequest().body(ApiResponse.error("Check the request fields and their formats."));
    }

    @ExceptionHandler(org.springframework.dao.DataAccessException.class)
    public ResponseEntity<ApiResponse<Void>> storageFailure(Exception ex) {
        log.error("Database operation failed [{}] ({})", getRequestId(), ex.getClass().getSimpleName());
        return ResponseEntity.internalServerError().body(ApiResponse.error("Unable to complete the operation. Refresh before retrying."));
    }

    @ExceptionHandler(RuntimeException.class)
    public ResponseEntity<?> handleRuntimeException(RuntimeException ex) {
        String message = ex.getMessage();
        if (message != null && (
                message.contains("Too many") ||
                message.contains("temporarily locked"))) {
            return ResponseEntity.status(429)
                    .body(ApiResponse.rateLimitExceeded(message));
        }
        Map<String, Object> body = new HashMap<>();
        body.put("error", "Bad Request");
        body.put("message", ex.getMessage());
        body.put("requestId", getRequestId());
        return new ResponseEntity<>(body, HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handleGenericException(Exception ex) {
        log.error("Unhandled server exception [requestId={}]: {}", getRequestId(), ex.getMessage(), ex);
        Map<String, Object> body = new HashMap<>();
        body.put("error", "Internal Server Error");
        body.put("message", "Something went wrong");
        body.put("requestId", getRequestId());
        return new ResponseEntity<>(body, HttpStatus.INTERNAL_SERVER_ERROR);
    }
}
