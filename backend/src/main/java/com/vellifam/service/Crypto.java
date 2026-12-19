package com.vellifam.service;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
@Service
public class Crypto {
  private final SecretKey fileKey; private final byte[] macKey;
  private final SecureRandom rnd = new SecureRandom();
  public Crypto(@Value("${app.file-key}") String fk, @Value("${app.jwt-secret}") String js) throws Exception {
    byte[] k = (fk != null && !fk.isBlank()) ? Base64.getDecoder().decode(fk.trim()) : sha256((js + "|file").getBytes(StandardCharsets.UTF_8));
    if (k.length != 32) k = sha256(k);
    fileKey = new SecretKeySpec(k, "AES");
    macKey = sha256((js + "|link").getBytes(StandardCharsets.UTF_8));
  }
  public static byte[] sha256(byte[] b){ try { return MessageDigest.getInstance("SHA-256").digest(b); } catch (Exception e){ throw new RuntimeException(e); } }
  public static String hex(byte[] b){ return HexFormat.of().formatHex(b); }
  public byte[] encrypt(byte[] plain){
    try { byte[] iv = new byte[12]; rnd.nextBytes(iv);
      Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, fileKey, new GCMParameterSpec(128, iv));
      byte[] ct = c.doFinal(plain); return ByteBuffer.allocate(12 + ct.length).put(iv).put(ct).array();
    } catch (Exception e){ throw new RuntimeException(e); }
  }
  public byte[] decrypt(byte[] data){
    try { Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
      c.init(Cipher.DECRYPT_MODE, fileKey, new GCMParameterSpec(128, data, 0, 12)); return c.doFinal(data, 12, data.length - 12);
    } catch (Exception e){ throw new RuntimeException(e); }
  }
  public String hmac(String s){
    try { Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(macKey, "HmacSHA256"));
      return Base64.getUrlEncoder().withoutPadding().encodeToString(m.doFinal(s.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e){ throw new RuntimeException(e); }
  }
  /** token = base64url(payload) + "." + hmac(payload) */
  public String sign(String payload){ String p = Base64.getUrlEncoder().withoutPadding().encodeToString(payload.getBytes(StandardCharsets.UTF_8)); return p + "." + hmac(p); }
  public String verify(String token){
    int i = token.lastIndexOf('.'); if (i < 0) return null;
    String p = token.substring(0, i);
    if (!MessageDigest.isEqual(hmac(p).getBytes(), token.substring(i + 1).getBytes())) return null;
    return new String(Base64.getUrlDecoder().decode(p), StandardCharsets.UTF_8);
  }
}
