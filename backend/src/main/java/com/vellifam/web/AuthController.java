package com.vellifam.web;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vellifam.domain.*;
import com.vellifam.security.JwtService;
import com.vellifam.service.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.*;
import static com.vellifam.service.Views.m;
@RestController @RequestMapping("/api") @Transactional
public class AuthController {
  private final Db db; private final PasswordEncoder pe; private final JwtService jwt; private final Access access;
  public AuthController(Db db, PasswordEncoder pe, JwtService jwt, Access a){ this.db = db; this.pe = pe; this.jwt = jwt; access = a; }
  static Map<String,Object> u(AppUser u){ return m("id", u.id, "name", u.name, "email", u.email); }
  @GetMapping("/health") public Map<String,Object> health(){ return m("status", "ok"); }
  @PostMapping("/auth/register") public Map<String,Object> register(@RequestBody Map<String,String> b){
    String name = b.getOrDefault("name", "").trim(), email = b.getOrDefault("email", "").trim().toLowerCase(), pw = b.getOrDefault("password", "");
    if (name.isEmpty() || !email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") || pw.length() < 8) throw ApiException.bad("Name, valid email and password (min 8 chars) required");
    if (db.one(AppUser.class, "e.email = ?1", email).isPresent()) throw new ApiException(HttpStatus.CONFLICT, "Email already registered");
    AppUser user = new AppUser(); user.name = name; user.email = email; user.passwordHash = pe.encode(pw); user = db.save(user);
    Workspace w = new Workspace(); w.name = name + "'s Family"; w.type = "FAMILY"; w = db.save(w);
    Membership mm = new Membership(); mm.workspaceId = w.id; mm.userId = user.id; mm.role = "OWNER"; db.save(mm);
    Person p = new Person(); p.workspaceId = w.id; p.name = name; p.relation = "Self"; db.save(p);
    AuditLog l = new AuditLog(); l.workspaceId = w.id; l.userId = user.id; l.userName = name; l.action = "REGISTER"; l.targetType = "USER"; l.targetId = user.id.toString(); db.save(l);
    return m("token", jwt.issue(user.id), "user", u(user));
  }
  @PostMapping("/auth/login") public Map<String,Object> login(@RequestBody Map<String,String> b){
    AppUser user = db.one(AppUser.class, "e.email = ?1", b.getOrDefault("email", "").trim().toLowerCase()).orElse(null);
    if (user == null || !pe.matches(b.getOrDefault("password", ""), user.passwordHash)) throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
    return m("token", jwt.issue(user.id), "user", u(user));
  }
  @GetMapping("/auth/me") public Map<String,Object> me(){ return u(access.user()); }

  @GetMapping("/workspaces") public List<Map<String,Object>> workspaces(){
    List<Map<String,Object>> r = new ArrayList<>();
    for (Membership mm : db.list(Membership.class, "e.userId = ?1", access.uid()))
      db.find(Workspace.class, mm.workspaceId).ifPresent(w -> r.add(m("id", w.id, "name", w.name, "type", w.type, "role", mm.role)));
    return r;
  }
  @PostMapping("/workspaces") public Map<String,Object> createWs(@RequestBody Map<String,String> b){
    Workspace w = new Workspace(); w.name = Optional.ofNullable(b.get("name")).filter(s -> !s.isBlank()).orElseThrow(() -> ApiException.bad("name required"));
    w.type = "INDIVIDUAL".equals(b.get("type")) ? "INDIVIDUAL" : "FAMILY"; w = db.save(w);
    Membership mm = new Membership(); mm.workspaceId = w.id; mm.userId = access.uid(); mm.role = "OWNER"; db.save(mm);
    access.audit(w.id, "WORKSPACE_CREATE", "WORKSPACE", w.id, w.name);
    return m("id", w.id, "name", w.name, "type", w.type, "role", "OWNER");
  }
  @GetMapping("/workspaces/{wid}/members") public List<Map<String,Object>> members(@PathVariable UUID wid){
    access.requireRole(wid, "VIEWER");
    return db.list(Membership.class, "e.workspaceId = ?1", wid).stream().map(mm -> { AppUser x = db.find(AppUser.class, mm.userId).orElse(new AppUser());
      return m("userId", mm.userId, "name", x.name, "email", x.email, "role", mm.role, "consentGiven", mm.consentGiven); }).toList();
  }
  static String role(String r){ if (r == null || !List.of("ADMIN","MEMBER","VIEWER","OWNER").contains(r)) throw ApiException.bad("Invalid role"); return r; }
  @PostMapping("/workspaces/{wid}/members") public Map<String,Object> addMember(@PathVariable UUID wid, @RequestBody Map<String,String> b){
    Membership me = access.requireRole(wid, "ADMIN");
    String r = role(b.get("role")); if (r.equals("OWNER") && !me.role.equals("OWNER")) throw ApiException.forbidden();
    AppUser x = db.one(AppUser.class, "e.email = ?1", String.valueOf(b.get("email")).trim().toLowerCase()).orElseThrow(() -> ApiException.bad("User must register first"));
    if (db.one(Membership.class, "e.workspaceId = ?1 and e.userId = ?2", wid, x.id).isPresent()) throw new ApiException(HttpStatus.CONFLICT, "Already a member");
    Membership mm = new Membership(); mm.workspaceId = wid; mm.userId = x.id; mm.role = r; db.save(mm);
    access.audit(wid, "MEMBER_ADD", "USER", x.id, x.email + " as " + r);
    return m("userId", x.id, "name", x.name, "email", x.email, "role", r, "consentGiven", true);
  }
  @PatchMapping("/workspaces/{wid}/members/{userId}") public Map<String,Object> patchMember(@PathVariable UUID wid, @PathVariable UUID userId, @RequestBody Map<String,String> b){
    Membership me = access.requireRole(wid, "ADMIN");
    Membership mm = db.one(Membership.class, "e.workspaceId = ?1 and e.userId = ?2", wid, userId).orElseThrow(ApiException::notFound);
    String r = role(b.get("role"));
    if ((r.equals("OWNER") || mm.role.equals("OWNER")) && !me.role.equals("OWNER")) throw ApiException.forbidden();
    mm.role = r; db.save(mm); access.audit(wid, "MEMBER_ROLE", "USER", userId, r);
    return m("userId", userId, "role", r);
  }
  @DeleteMapping("/workspaces/{wid}") public Map<String,Object> deleteWs(@PathVariable UUID wid){
    access.requireRole(wid, "OWNER");
    for (Doc d : db.list(Doc.class, "e.workspaceId = ?1", wid)) db.deleteWhere(DocBlob.class, "e.id = ?1", d.id);
    for (Class<?> c : List.of(DocField.class, DocPage.class, Doc.class, Person.class, TaskItem.class, Contradiction.class, GraphEntity.class, Relation.class, LifeEvent.class, EmergencyGrant.class, Notification.class, AuditLog.class, Membership.class))
      db.deleteWhere(c, "e.workspaceId = ?1", wid);
    db.deleteWhere(Workspace.class, "e.id = ?1", wid);
    return m("deleted", true);
  }
  @GetMapping("/workspaces/{wid}/export") public Map<String,Object> export(@PathVariable UUID wid){
    access.requireRole(wid, "ADMIN"); access.audit(wid, "WORKSPACE_EXPORT", "WORKSPACE", wid, null);
    Workspace w = db.find(Workspace.class, wid).orElseThrow(ApiException::notFound);
    return m("workspace", m("id", w.id, "name", w.name, "type", w.type), "exportedAt", java.time.Instant.now(),
      "people", db.list(Person.class, "e.workspaceId = ?1", wid).stream().map(Views::person).toList(),
      "documents", db.list(Doc.class, "e.workspaceId = ?1", wid).stream().map(d -> Views.doc(d, db.list(DocField.class, "e.documentId = ?1", d.id))).toList(),
      "tasks", db.list(TaskItem.class, "e.workspaceId = ?1", wid).stream().map(t -> Views.task(t, null)).toList(),
      "entities", db.list(GraphEntity.class, "e.workspaceId = ?1", wid), "relations", db.list(Relation.class, "e.workspaceId = ?1", wid),
      "emergency", w.emergencyJson);
  }
  // People
  @GetMapping("/workspaces/{wid}/people") public List<Map<String,Object>> people(@PathVariable UUID wid){ access.requireRole(wid, "VIEWER"); return db.list(Person.class, "e.workspaceId = ?1", wid).stream().map(Views::person).toList(); }
  @PostMapping("/workspaces/{wid}/people") public Map<String,Object> addPerson(@PathVariable UUID wid, @RequestBody Map<String,String> b){
    access.requireRole(wid, "MEMBER"); Person p = new Person(); p.workspaceId = wid; fill(p, b); p = db.save(p); access.audit(wid, "PERSON_CREATE", "PERSON", p.id, p.name); return Views.person(p);
  }
  @PutMapping("/workspaces/{wid}/people/{id}") public Map<String,Object> putPerson(@PathVariable UUID wid, @PathVariable UUID id, @RequestBody Map<String,String> b){
    access.requireRole(wid, "MEMBER"); Person p = db.find(Person.class, id).filter(x -> x.workspaceId.equals(wid)).orElseThrow(ApiException::notFound);
    fill(p, b); db.save(p); access.audit(wid, "PERSON_UPDATE", "PERSON", id, p.name); return Views.person(p);
  }
  @DeleteMapping("/workspaces/{wid}/people/{id}") public Map<String,Object> delPerson(@PathVariable UUID wid, @PathVariable UUID id){
    access.requireRole(wid, "ADMIN"); Person p = db.find(Person.class, id).filter(x -> x.workspaceId.equals(wid)).orElseThrow(ApiException::notFound);
    db.remove(p); access.audit(wid, "PERSON_DELETE", "PERSON", id, p.name); return m("deleted", true);
  }
  static void fill(Person p, Map<String,String> b){
    if (b.get("name") != null) p.name = b.get("name"); if (p.name == null || p.name.isBlank()) throw ApiException.bad("name required");
    if (b.containsKey("relation")) p.relation = b.get("relation");
    if (b.containsKey("dateOfBirth")) p.dateOfBirth = b.get("dateOfBirth") == null || b.get("dateOfBirth").isBlank() ? null : java.time.LocalDate.parse(b.get("dateOfBirth"));
  }
  // Audit
  @GetMapping("/workspaces/{wid}/audit") public List<Map<String,Object>> audit(@PathVariable UUID wid){
    access.requireRole(wid, "ADMIN");
    return db.list(AuditLog.class, "e.workspaceId = ?1 order by e.at desc", wid).stream().limit(500)
      .map(l -> m("id", l.id, "at", l.at, "userName", l.userName, "action", l.action, "targetType", l.targetType, "targetId", l.targetId, "detail", l.detail, "ip", l.ip)).toList();
  }
}
