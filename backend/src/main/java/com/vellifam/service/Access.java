package com.vellifam.service;
import com.vellifam.domain.*;
import com.vellifam.web.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.*;
import java.time.Instant;
import java.util.*;
@Service
public class Access {
  public static final List<String> ROLES = List.of("EMERGENCY","VIEWER","MEMBER","ADMIN","OWNER");
  private final Db db;
  public Access(Db db){ this.db = db; }
  public UUID uid(){
    var a = SecurityContextHolder.getContext().getAuthentication();
    if (a == null || !(a.getPrincipal() instanceof UUID u)) throw new ApiException(HttpStatus.UNAUTHORIZED, "Unauthorized");
    return u;
  }
  public AppUser user(){ return db.find(AppUser.class, uid()).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Unauthorized")); }
  public Membership requireRole(UUID wid, String minRole){
    UUID u = uid();
    Membership m = db.one(Membership.class, "e.workspaceId = ?1 and e.userId = ?2", wid, u).orElse(null);
    if (m == null) {
      // emergency grant access (read-only, emergency endpoints only)
      if ("EMERGENCY".equals(minRole) && !db.list(EmergencyGrant.class, "e.workspaceId = ?1 and e.userId = ?2 and e.expiresAt > ?3", wid, u, Instant.now()).isEmpty()) {
        Membership em = new Membership(); em.workspaceId = wid; em.userId = u; em.role = "EMERGENCY"; return em;
      }
      throw ApiException.notFound();
    }
    if (ROLES.indexOf(m.role) < ROLES.indexOf(minRole)) throw ApiException.forbidden();
    return m;
  }
  public void audit(UUID wid, String action, String targetType, Object targetId, String detail){
    AuditLog l = new AuditLog(); l.workspaceId = wid; l.action = action; l.targetType = targetType;
    l.targetId = targetId == null ? null : targetId.toString(); l.detail = detail;
    try { var u = user(); l.userId = u.id; l.userName = u.name; } catch (Exception ignored) { l.userName = "system"; }
    try { HttpServletRequest r = ((ServletRequestAttributes) RequestContextHolder.currentRequestAttributes()).getRequest();
      String xf = r.getHeader("X-Forwarded-For"); l.ip = xf != null ? xf.split(",")[0].trim() : r.getRemoteAddr(); } catch (Exception ignored) {}
    db.save(l);
  }
}
