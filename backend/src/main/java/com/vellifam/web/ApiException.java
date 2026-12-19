package com.vellifam.web;
import org.springframework.http.HttpStatus;
public class ApiException extends RuntimeException {
  public final HttpStatus status;
  public ApiException(HttpStatus s, String m){ super(m); status = s; }
  public static ApiException notFound(){ return new ApiException(HttpStatus.NOT_FOUND, "Not found"); }
  public static ApiException bad(String m){ return new ApiException(HttpStatus.BAD_REQUEST, m); }
  public static ApiException forbidden(){ return new ApiException(HttpStatus.FORBIDDEN, "Insufficient role"); }
}
