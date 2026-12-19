package com.vellifam.security;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import javax.crypto.SecretKey;
import java.security.MessageDigest;
import java.util.*;
@Service
public class JwtService {
  private final SecretKey key;
  public JwtService(@Value("${app.jwt-secret}") String secret) throws Exception {
    key = Keys.hmacShaKeyFor(MessageDigest.getInstance("SHA-256").digest(secret.getBytes()));
  }
  public String issue(UUID uid){ return Jwts.builder().subject(uid.toString()).issuedAt(new Date()).expiration(new Date(System.currentTimeMillis()+7L*86400000)).signWith(key).compact(); }
  public UUID parse(String t){ return UUID.fromString(Jwts.parser().verifyWith(key).build().parseSignedClaims(t).getPayload().getSubject()); }
}
