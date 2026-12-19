package com.vellifam.web;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import java.util.Map;
@RestControllerAdvice
public class ErrorHandler {
  @ExceptionHandler(ApiException.class) ResponseEntity<?> api(ApiException e){ return ResponseEntity.status(e.status).body(Map.of("error", e.getMessage())); }
  @ExceptionHandler(MaxUploadSizeExceededException.class) ResponseEntity<?> size(){ return ResponseEntity.status(413).body(Map.of("error","File exceeds 20MB")); }
  @ExceptionHandler(IllegalArgumentException.class) ResponseEntity<?> ia(IllegalArgumentException e){ return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(e.getMessage()))); }
}
