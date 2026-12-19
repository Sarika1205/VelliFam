package com.vellifam.web;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vellifam.domain.*;
import com.vellifam.service.*;
import org.springframework.http.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.*;
import java.util.*;
import java.util.stream.*;
import static com.vellifam.service.Views.m;
@RestController @RequestMapping("/api/workspaces/{wid}") @Transactional
public class FeatureController {
  private final Db db; private final Access access; private final ContradictionService cs; private final AiClient ai; private final Crypto crypto;
  private final ObjectMapper om = new ObjectMapper().findAndRegisterModules();
  public FeatureController(Db db, Access a, ContradictionService cs, AiClient ai, Crypto c){ this.db = db; access = a; this.cs = cs; this.ai = ai; crypto = c; }
  List<Doc> docs(UUID wid){ return db.list(Doc.class, "e.workspaceId = ?1", wid); }
  static UUID uuid(Object o){ return o == null || String.valueOf(o).isBlank() ? null : UUID.fromString(String.valueOf(o)); }

  // ---------- Graph ----------
  @GetMapping("/graph") public Map<String,Object> graph(@PathVariable UUID wid){
    access.requireRole(wid, "VIEWER");
    List<Map<String,Object>> nodes = new ArrayList<>(), edges = new ArrayList<>();
    for (Person p : db.list(Person.class, "e.workspaceId = ?1", wid)) nodes.add(m("id", "person:" + p.id, "type", "PERSON", "label", p.name, "meta", m("relation", p.relation)));
    for (Doc d : docs(wid)) {
      nodes.add(m("id", "doc:" + d.id, "type", "DOCUMENT", "label", d.name, "meta", m("category", d.category, "status", d.status, "expiryDate", d.expiryDate)));
      if (d.personId != null) edges.add(m("id", "auto:" + d.id, "source", "person:" + d.personId, "target", "doc:" + d.id, "label", "owns"));
      if (d.parentDocumentId != null) edges.add(m("id", "ver:" + d.id, "source", "doc:" + d.id, "target", "doc:" + d.parentDocumentId, "label", "replaces"));
    }
    for (GraphEntity e : db.list(GraphEntity.class, "e.workspaceId = ?1", wid)) {
      nodes.add(m("id", "entity:" + e.id, "type", e.type, "label", e.name, "meta", m("details", e.details)));
      if (e.ownerPersonId != null) edges.add(m("id", "own:" + e.id, "source", "person:" + e.ownerPersonId, "target", "entity:" + e.id, "label", "owns"));
    }
    for (LifeEvent le : db.list(LifeEvent.class, "e.workspaceId = ?1", wid)) {
      nodes.add(m("id", "entity:" + le.id, "type", "EVENT", "label", le.type + " " + le.date, "meta", m()));
      if (le.personId != null) edges.add(m("id", "ev:" + le.id, "source", "person:" + le.personId, "target", "entity:" + le.id, "label", "life event"));
    }
    for (Relation r : db.list(Relation.class, "e.workspaceId = ?1", wid)) edges.add(m("id", r.id.toString(), "source", r.sourceId, "target", r.targetId, "label", r.label));
    return m("nodes", nodes, "edges", edges);
  }
  @GetMapping("/entities") public List<GraphEntity> entities(@PathVariable UUID wid){ access.requireRole(wid, "VIEWER"); return db.list(GraphEntity.class, "e.workspaceId = ?1", wid); }
  @PostMapping("/entities") public GraphEntity addEntity(@PathVariable UUID wid, @RequestBody Map<String,Object> b){
    access.requireRole(wid, "MEMBER"); GraphEntity e = new GraphEntity(); e.workspaceId = wid;
    e.type = String.valueOf(b.getOrDefault("type", "PROPERTY")); if (!List.of("PROPERTY","BANK_ACCOUNT","POLICY","LOAN","VEHICLE").contains(e.type)) throw ApiException.bad("Invalid type");
    e.name = String.valueOf(b.getOrDefault("name", "")); e.ownerPersonId = uuid(b.get("ownerPersonId")); e.details = b.get("details") == null ? null : String.valueOf(b.get("details"));
    e = db.save(e); access.audit(wid, "ENTITY_CREATE", "ENTITY", e.id, e.name); return e;
  }
  @DeleteMapping("/entities/{id}") public Map<String,Object> delEntity(@PathVariable UUID wid, @PathVariable UUID id){
    access.requireRole(wid, "MEMBER"); GraphEntity e = db.find(GraphEntity.class, id).filter(x -> x.workspaceId.equals(wid)).orElseThrow(ApiException::notFound);
    db.deleteWhere(Relation.class, "e.sourceId = ?1 or e.targetId = ?1", "entity:" + id); db.remove(e); access.audit(wid, "ENTITY_DELETE", "ENTITY", id, e.name); return m("deleted", true);
  }
  @PostMapping("/relations") public Map<String,Object> addRel(@PathVariable UUID wid, @RequestBody Map<String,String> b){
    access.requireRole(wid, "MEMBER");
    Set<String> ids = ((List<Map<String,Object>>) graph(wid).get("nodes")).stream().map(n -> (String) n.get("id")).collect(Collectors.toSet());
    if (!ids.contains(b.get("sourceId")) || !ids.contains(b.get("targetId"))) throw ApiException.bad("Unknown node");
    Relation r = new Relation(); r.workspaceId = wid; r.sourceId = b.get("sourceId"); r.targetId = b.get("targetId"); r.label = b.getOrDefault("label", "related to");
    r = db.save(r); access.audit(wid, "RELATION_CREATE", "RELATION", r.id, r.sourceId + " -> " + r.targetId);
    return m("id", r.id.toString(), "source", r.sourceId, "target", r.targetId, "label", r.label);
  }
  @DeleteMapping("/relations/{id}") public Map<String,Object> delRel(@PathVariable UUID wid, @PathVariable UUID id){
    access.requireRole(wid, "MEMBER"); Relation r = db.find(Relation.class, id).filter(x -> x.workspaceId.equals(wid)).orElseThrow(ApiException::notFound);
    db.remove(r); access.audit(wid, "RELATION_DELETE", "RELATION", id, null); return m("deleted", true);
  }
  @SuppressWarnings("unchecked")
  @GetMapping("/graph/impact/{nodeId}") public Map<String,Object> impact(@PathVariable UUID wid, @PathVariable String nodeId){
    var g = graph(wid);
    Map<String, Map<String,Object>> nodes = new HashMap<>(); ((List<Map<String,Object>>) g.get("nodes")).forEach(n -> nodes.put((String) n.get("id"), n));
    if (!nodes.containsKey(nodeId)) throw ApiException.notFound();
    Map<String, List<String[]>> adj = new HashMap<>();
    for (var e : (List<Map<String,Object>>) g.get("edges")) { String s = (String) e.get("source"), t = (String) e.get("target"), l = (String) e.get("label");
      adj.computeIfAbsent(s, k -> new ArrayList<>()).add(new String[]{t, l}); adj.computeIfAbsent(t, k -> new ArrayList<>()).add(new String[]{s, l}); }
    List<Map<String,Object>> affected = new ArrayList<>(); Set<String> seen = new HashSet<>(Set.of(nodeId)); List<String> frontier = List.of(nodeId);
    for (int hop = 1; hop <= 2; hop++) { List<String> next = new ArrayList<>();
      for (String f : frontier) for (String[] e : adj.getOrDefault(f, List.of())) if (seen.add(e[0]) && nodes.containsKey(e[0])) {
        next.add(e[0]); var n = nodes.get(e[0]);
        affected.add(m("id", e[0], "label", n.get("label"), "type", n.get("type"), "reason", (hop == 1 ? "Directly linked" : "Linked via " + nodes.get(f).get("label")) + " (" + e[1] + "); may need review if this changes"));
      }
      frontier = next; }
    return m("affected", affected);
  }

  // ---------- Contradictions ----------
  @GetMapping("/contradictions") public List<Map<String,Object>> contradictions(@PathVariable UUID wid){
    access.requireRole(wid, "VIEWER"); return db.list(Contradiction.class, "e.workspaceId = ?1 and e.active = true", wid).stream().map(cs::view).toList();
  }
  @PostMapping("/contradictions/{id}/resolve") public Map<String,Object> resolve(@PathVariable UUID wid, @PathVariable UUID id, @RequestBody Map<String,String> b){
    access.requireRole(wid, "MEMBER"); Contradiction c = db.find(Contradiction.class, id).filter(x -> x.workspaceId.equals(wid)).orElseThrow(ApiException::notFound);
    String s = b.getOrDefault("status", "RESOLVED"); if (!List.of("RESOLVED","DISMISSED","OPEN").contains(s)) throw ApiException.bad("Invalid status");
    c.status = s; c.resolutionNote = b.get("note"); db.save(c); access.audit(wid, "CONTRADICTION_" + s, "CONTRADICTION", id, c.resolutionNote); return cs.view(c);
  }

  // ---------- Checklists ----------
  @GetMapping("/checklists") public List<Map<String,Object>> checklists(@PathVariable UUID wid){ access.requireRole(wid, "VIEWER"); return Rules.CHECKLISTS.stream().map(Rules::view).toList(); }
  @GetMapping("/checklists/{key}/evaluate") public Map<String,Object> evaluate(@PathVariable UUID wid, @PathVariable String key, @RequestParam(required = false) UUID personId){
    access.requireRole(wid, "VIEWER"); var c = Rules.checklist(key); if (c == null) throw ApiException.notFound();
    return m("key", c.key(), "name", c.name(), "items", evalItems(wid, c, personId), "disclaimer", Rules.DISCLAIMER);
  }
  List<Map<String,Object>> evalItems(UUID wid, Rules.Checklist c, UUID personId){
    List<Doc> ds = docs(wid).stream().filter(d -> personId == null || personId.equals(d.personId)).toList();
    List<Map<String,Object>> out = new ArrayList<>();
    for (var it : c.items()) {
      List<Doc> match = ds.stream().filter(d -> it.categories().contains(d.category)).toList();
      if (match.isEmpty()) { out.add(m("label", it.label(), "status", "MISSING", "documentId", null, "documentName", null, "reason", "No " + String.join("/", it.categories()) + " document found")); continue; }
      Doc best = match.stream().filter(d -> "VERIFIED".equals(d.status)).findFirst().orElse(match.get(0));
      String st; String reason;
      if (best.expiryDate != null && best.expiryDate.isBefore(LocalDate.now())) { st = "EXPIRED"; reason = "Expired on " + best.expiryDate; }
      else if ("VERIFIED".equals(best.status)) { st = "CONFIRMED"; reason = "Verified document on file"; }
      else if ("FAILED".equals(best.status)) { st = "POSSIBLE"; reason = "Document could not be processed automatically"; }
      else { st = "NEEDS_VERIFICATION"; reason = "Extracted values not yet verified by a person"; }
      out.add(m("label", it.label(), "status", st, "documentId", best.id, "documentName", best.name, "reason", reason));
    }
    return out;
  }

  // ---------- Life events ----------
  @GetMapping("/life-event-types") public List<Map<String,Object>> eventTypes(@PathVariable UUID wid){ access.requireRole(wid, "VIEWER"); return Rules.EVENTS.stream().map(e -> m("key", e.key(), "name", e.name(), "icon", e.icon())).toList(); }
  @PostMapping("/life-events") public Map<String,Object> createEvent(@PathVariable UUID wid, @RequestBody Map<String,Object> b) throws Exception {
    access.requireRole(wid, "MEMBER"); var et = Rules.event(String.valueOf(b.get("type"))); if (et == null) throw ApiException.bad("Unknown event type");
    LifeEvent le = new LifeEvent(); le.workspaceId = wid; le.type = et.key(); le.personId = uuid(b.get("personId"));
    le.date = b.get("date") == null || String.valueOf(b.get("date")).isBlank() ? LocalDate.now() : LocalDate.parse(String.valueOf(b.get("date")));
    le.notes = b.get("notes") == null ? null : String.valueOf(b.get("notes"));
    List<Map<String,Object>> relevant = docs(wid).stream().filter(d -> et.categories().contains(d.category) && (le.personId == null || d.personId == null || le.personId.equals(d.personId)))
      .map(d -> m("documentId", d.id, "name", d.name, "why", d.category + " documents are commonly affected by " + et.name().toLowerCase())).collect(Collectors.toList());
    List<Map<String,Object>> missing = new ArrayList<>();
    for (String ck : et.checklists()) for (var it : evalItems(wid, Rules.checklist(ck), le.personId)) if ("MISSING".equals(it.get("status")) || "EXPIRED".equals(it.get("status")))
      missing.add(m("label", it.get("label"), "reason", it.get("reason")));
    List<Map<String,Object>> tasks = new ArrayList<>();
    for (var tt : et.tasks()) { TaskItem t = new TaskItem(); t.workspaceId = wid; t.title = tt.title(); t.description = et.name() + " — generated from life event"; t.dueDate = le.date.plusDays(tt.dueOffsetDays()); t.priority = tt.priority(); t.lifeEventId = le.id; tasks.add(Views.task(db.save(t), null)); }
    var result = m("id", le.id, "type", le.type, "personId", le.personId, "date", le.date, "relevantDocuments", relevant, "missing", missing, "tasks", tasks, "nextSteps", et.nextSteps(), "disclaimer", Rules.DISCLAIMER);
    le.resultJson = om.writeValueAsString(result); db.save(le);
    access.audit(wid, "LIFE_EVENT_CREATE", "LIFE_EVENT", le.id, le.type);
    return result;
  }
  @SuppressWarnings("unchecked")
  @GetMapping("/life-events") public List<Map<String,Object>> events(@PathVariable UUID wid) throws Exception {
    access.requireRole(wid, "VIEWER"); List<Map<String,Object>> r = new ArrayList<>();
    for (LifeEvent le : db.list(LifeEvent.class, "e.workspaceId = ?1 order by e.createdAt desc", wid)) {
      Map<String,Object> v = om.readValue(le.resultJson, Map.class);
      v.put("tasks", db.list(TaskItem.class, "e.lifeEventId = ?1", le.id).stream().map(t -> Views.task(t, null)).toList()); r.add(v);
    }
    return r;
  }

  // ---------- Tasks & reminders ----------
  Map<String,Object> tv(TaskItem t){ return Views.task(t, t.assigneeUserId == null ? null : db.find(AppUser.class, t.assigneeUserId).map(u -> u.name).orElse(null)); }
  @GetMapping("/tasks") public List<Map<String,Object>> tasks(@PathVariable UUID wid){ access.requireRole(wid, "VIEWER"); return db.list(TaskItem.class, "e.workspaceId = ?1 order by e.dueDate", wid).stream().map(this::tv).toList(); }
  @PostMapping("/tasks") public Map<String,Object> addTask(@PathVariable UUID wid, @RequestBody Map<String,Object> b){
    access.requireRole(wid, "MEMBER"); TaskItem t = new TaskItem(); t.workspaceId = wid;
    t.title = String.valueOf(b.getOrDefault("title", "")); if (t.title.isBlank()) throw ApiException.bad("title required");
    t.description = (String) b.get("description"); t.dueDate = b.get("dueDate") == null || String.valueOf(b.get("dueDate")).isBlank() ? null : LocalDate.parse(String.valueOf(b.get("dueDate")));
    t.priority = String.valueOf(b.getOrDefault("priority", "MEDIUM")); t.documentId = uuid(b.get("documentId")); t.assigneeUserId = uuid(b.get("assigneeUserId"));
    t = db.save(t); access.audit(wid, "TASK_CREATE", "TASK", t.id, t.title); return tv(t);
  }
  @PatchMapping("/tasks/{id}") public Map<String,Object> patchTask(@PathVariable UUID wid, @PathVariable UUID id, @RequestBody Map<String,Object> b){
    access.requireRole(wid, "MEMBER"); TaskItem t = db.find(TaskItem.class, id).filter(x -> x.workspaceId.equals(wid)).orElseThrow(ApiException::notFound);
    if (b.containsKey("status")) { t.status = "DONE".equals(b.get("status")) ? "DONE" : "OPEN"; t.completedAt = t.status.equals("DONE") ? Instant.now() : null; }
    if (b.containsKey("assigneeUserId")) t.assigneeUserId = uuid(b.get("assigneeUserId"));
    if (b.containsKey("dueDate")) t.dueDate = b.get("dueDate") == null ? null : LocalDate.parse(String.valueOf(b.get("dueDate")));
    db.save(t); access.audit(wid, "TASK_UPDATE", "TASK", id, b.toString()); return tv(t);
  }
  List<Map<String,Object>> reminderList(UUID wid){
    List<Map<String,Object>> r = new ArrayList<>();
    Set<UUID> superseded = docs(wid).stream().map(d -> d.parentDocumentId).filter(Objects::nonNull).collect(Collectors.toSet());
    for (Doc d : docs(wid)) if (d.expiryDate != null && !superseded.contains(d.id)) r.add(Views.reminder(d.id, d.name, "EXPIRY", d.expiryDate));
    for (TaskItem t : db.list(TaskItem.class, "e.workspaceId = ?1 and e.status = 'OPEN' and e.dueDate is not null", wid)) { var x = Views.reminder(t.documentId, t.title, "TASK", t.dueDate); x.put("taskId", t.id); r.add(x); }
    r.sort(Comparator.comparing(x -> (LocalDate) x.get("dueDate")));
    return r;
  }
  @GetMapping("/reminders") public List<Map<String,Object>> reminders(@PathVariable UUID wid){ access.requireRole(wid, "VIEWER"); return reminderList(wid); }
  @PostMapping("/calendar/link") public Map<String,Object> calLink(@PathVariable UUID wid){
    access.requireRole(wid, "VIEWER"); access.audit(wid, "CALENDAR_LINK", "WORKSPACE", wid, null);
    return m("url", "/api/workspaces/" + wid + "/calendar.ics?token=" + crypto.sign("cal|" + wid));
  }
  @GetMapping(value = "/calendar.ics") public ResponseEntity<String> ics(@PathVariable UUID wid, @RequestParam String token){
    if (!("cal|" + wid).equals(crypto.verify(token))) throw ApiException.notFound();
    StringBuilder sb = new StringBuilder("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//VelliFam//EN\r\n");
    for (var r : reminderList(wid)) { String d = r.get("dueDate").toString().replace("-", "");
      sb.append("BEGIN:VEVENT\r\nUID:").append(UUID.nameUUIDFromBytes((r.get("kind") + "" + r.get("documentName") + d).getBytes())).append("@vellifam\r\nDTSTAMP:").append(d).append("T000000Z\r\nDTSTART;VALUE=DATE:").append(d)
        .append("\r\nSUMMARY:").append("EXPIRY".equals(r.get("kind")) ? "Expires: " : "Task: ").append(String.valueOf(r.get("documentName")).replaceAll("[\\r\\n,;]", " ")).append("\r\nEND:VEVENT\r\n"); }
    sb.append("END:VCALENDAR\r\n");
    return ResponseEntity.ok().contentType(MediaType.parseMediaType("text/calendar")).body(sb.toString());
  }
  @Scheduled(cron = "0 0 6 * * *")
  public void dailyReminders(){
    for (Workspace w : db.list(Workspace.class, null)) for (var r : reminderList(w.id)) {
      if ("INFO".equals(r.get("level"))) continue;
      String key = w.id + "|" + r.get("kind") + "|" + r.get("documentName") + "|" + r.get("dueDate") + "|" + r.get("level");
      if (db.one(Notification.class, "e.dedupeKey = ?1", key).isPresent()) continue;
      Notification n = new Notification(); n.workspaceId = w.id; n.documentId = (UUID) r.get("documentId"); n.level = (String) r.get("level"); n.dedupeKey = key;
      n.message = r.get("documentName") + " due " + r.get("dueDate") + " (" + r.get("daysLeft") + " days)"; db.save(n);
    }
  }

  // ---------- Dashboard ----------
  @GetMapping("/dashboard") public Map<String,Object> dashboard(@PathVariable UUID wid){
    access.requireRole(wid, "VIEWER");
    List<Doc> ds = docs(wid); long verified = ds.stream().filter(d -> "VERIFIED".equals(d.status)).count();
    long needsReview = ds.stream().filter(d -> "NEEDS_REVIEW".equals(d.status)).count();
    long expired = ds.stream().filter(d -> d.expiryDate != null && d.expiryDate.isBefore(LocalDate.now())).count();
    List<TaskItem> all = db.list(TaskItem.class, "e.workspaceId = ?1", wid); long open = all.stream().filter(t -> "OPEN".equals(t.status)).count();
    long contr = db.count(Contradiction.class, "e.workspaceId = ?1 and e.active = true and e.status = 'OPEN'", wid);
    List<Map<String,Object>> missing = new ArrayList<>(); int totalItems = 0, okItems = 0;
    for (var c : Rules.CHECKLISTS) for (var it : evalItems(wid, c, null)) { totalItems++; if (!"MISSING".equals(it.get("status"))) okItems++; else missing.add(m("checklist", c.name(), "label", it.get("label"))); }
    double s1 = ds.isEmpty() ? 0 : (double) verified / ds.size(), s2 = totalItems == 0 ? 0 : (double) okItems / totalItems,
      s3 = ds.isEmpty() ? 0 : 1 - (double) expired / ds.size(), s4 = all.isEmpty() ? 1 : 1 - (double) open / all.size(), s5 = contr == 0 ? 1 : Math.max(0, 1 - contr / 5.0);
    var bd = List.of(m("name", "Verified documents", "score", (int) Math.round(s1 * 30), "weight", 30, "detail", verified + " of " + ds.size() + " documents verified"),
      m("name", "Checklist completeness", "score", (int) Math.round(s2 * 25), "weight", 25, "detail", okItems + " of " + totalItems + " checklist items have a document"),
      m("name", "No expired documents", "score", (int) Math.round(s3 * 20), "weight", 20, "detail", expired + " expired"),
      m("name", "Open tasks", "score", (int) Math.round(s4 * 15), "weight", 15, "detail", open + " open of " + all.size()),
      m("name", "Open contradictions", "score", (int) Math.round(s5 * 10), "weight", 10, "detail", contr + " open"));
    int score = bd.stream().mapToInt(x -> (Integer) x.get("score")).sum();
    var rem = reminderList(wid);
    return m("readiness", m("score", score, "label", score >= 80 ? "Well prepared" : score >= 50 ? "Getting there" : "Needs attention", "breakdown", bd, "note", "Reflects documented completeness and pending tasks, not legal validity."),
      "counts", m("documents", ds.size(), "people", db.count(Person.class, "e.workspaceId = ?1", wid), "needsReview", needsReview, "openTasks", open, "contradictions", contr,
        "expiringSoon", rem.stream().filter(r -> "EXPIRY".equals(r.get("kind")) && (Long) r.get("daysLeft") <= 90).count()),
      "expiring", rem.stream().filter(r -> "EXPIRY".equals(r.get("kind"))).limit(10).toList(),
      "tasks", all.stream().filter(t -> "OPEN".equals(t.status)).limit(10).map(this::tv).toList(),
      "recentDocuments", ds.stream().sorted(Comparator.comparing((Doc d) -> d.uploadedAt).reversed()).limit(6).map(d -> Views.doc(d, null)).toList(),
      "missing", missing.stream().limit(12).toList());
  }

  // ---------- Assistant ----------
  @SuppressWarnings("unchecked")
  @PostMapping("/assistant/ask") public Map<String,Object> ask(@PathVariable UUID wid, @RequestBody Map<String,String> b){
    access.requireRole(wid, "VIEWER"); String q = b.getOrDefault("question", "").trim(); if (q.isEmpty()) throw ApiException.bad("question required");
    Map<UUID, Doc> byId = new HashMap<>(); docs(wid).forEach(d -> byId.put(d.id, d));
    Set<String> terms = Arrays.stream(q.toLowerCase().split("[^a-z0-9]+")).filter(t -> t.length() > 2).collect(Collectors.toSet());
    List<DocPage> pages = db.list(DocPage.class, "e.workspaceId = ?1", wid);
    record Scored(DocPage p, long s){}
    List<Scored> top = pages.stream().map(p -> new Scored(p, terms.stream().filter(t -> p.text != null && p.text.toLowerCase().contains(t)).count()))
      .filter(s -> s.s() > 0).sorted(Comparator.comparingLong(Scored::s).reversed()).limit(8).toList();
    List<Map<String,Object>> chunks = top.stream().filter(s -> byId.containsKey(s.p().documentId)).map(s -> m("documentId", s.p().documentId, "documentName", byId.get(s.p().documentId).name, "page", s.p().pageNo,
      "text", s.p().text.length() > 3000 ? s.p().text.substring(0, 3000) : s.p().text)).collect(Collectors.toList());
    List<Map<String,Object>> facts = db.list(DocField.class, "e.workspaceId = ?1", wid).stream().filter(f -> byId.containsKey(f.documentId))
      .map(f -> m("documentId", f.documentId, "documentName", byId.get(f.documentId).name, "page", f.page, "key", f.fkey, "value", f.fvalue, "verified", f.verified)).collect(Collectors.toList());
    access.audit(wid, "ASSISTANT_ASK", "WORKSPACE", wid, q.length() > 200 ? q.substring(0, 200) : q);
    try {
      Map<String,Object> r = ai.answer(m("question", q, "chunks", chunks, "facts", facts));
      List<Map<String,Object>> cits = new ArrayList<>();
      for (var c : (List<Map<String,Object>>) r.getOrDefault("citations", List.of())) { var d = byId.get(uuid(c.get("documentId")));
        if (d == null) continue; var cc = new LinkedHashMap<>(c); cc.put("date", d.issueDate != null ? d.issueDate : d.expiryDate); cits.add(cc); }
      return m("answer", r.get("answer"), "grounded", Boolean.TRUE.equals(r.get("grounded")) && !cits.isEmpty(), "citations", cits);
    } catch (Exception e) {
      if (chunks.isEmpty()) return m("answer", "I couldn't find anything about that in your documents.", "grounded", false, "citations", List.of());
      List<Map<String,Object>> cits = chunks.stream().limit(3).map(c -> { var d = byId.get((UUID) c.get("documentId")); String t = (String) c.get("text");
        return m("documentId", c.get("documentId"), "documentName", c.get("documentName"), "page", c.get("page"), "text", t.length() > 300 ? t.substring(0, 300) : t, "date", d.issueDate); }).collect(Collectors.toList());
      return m("answer", "The AI service is unavailable, so here are the most relevant passages from your documents (extractive results, not an interpreted answer).", "grounded", true, "citations", cits);
    }
  }

  // ---------- Emergency ----------
  static final java.util.regex.Pattern SECRET = java.util.regex.Pattern.compile("(?i)\"[^\"]*(password|passwd|pin|cvv|otp)[^\"]*\"\\s*:");
  @SuppressWarnings("unchecked")
  @GetMapping("/emergency") public Map<String,Object> emergency(@PathVariable UUID wid) throws Exception {
    access.requireRole(wid, "EMERGENCY"); access.audit(wid, "EMERGENCY_VIEW", "WORKSPACE", wid, null);
    Workspace w = db.find(Workspace.class, wid).orElseThrow(ApiException::notFound);
    if (w.emergencyJson == null) return m("contacts", List.of(), "instructions", "", "documentLocations", List.of(), "representatives", List.of(), "insuranceSummary", "");
    return om.readValue(w.emergencyJson, Map.class);
  }
  @PutMapping("/emergency") public Map<String,Object> putEmergency(@PathVariable UUID wid, @RequestBody Map<String,Object> b) throws Exception {
    access.requireRole(wid, "ADMIN"); String json = om.writeValueAsString(b);
    if (SECRET.matcher(json).find() || json.toLowerCase().matches("(?s).*\\b(password|cvv|otp)\\b.*")) throw ApiException.bad("Do not store passwords, PINs, CVVs or OTPs in the emergency workspace");
    Workspace w = db.find(Workspace.class, wid).orElseThrow(ApiException::notFound); w.emergencyJson = json; db.save(w);
    access.audit(wid, "EMERGENCY_UPDATE", "WORKSPACE", wid, null); return b;
  }
  Map<String,Object> gv(EmergencyGrant g){ return m("id", g.id, "userId", g.userId, "userName", db.find(AppUser.class, g.userId).map(u -> u.name).orElse(null), "reason", g.reason, "expiresAt", g.expiresAt, "createdAt", g.createdAt, "active", g.expiresAt.isAfter(Instant.now())); }
  @GetMapping("/emergency/grants") public List<Map<String,Object>> grants(@PathVariable UUID wid){ access.requireRole(wid, "ADMIN"); return db.list(EmergencyGrant.class, "e.workspaceId = ?1", wid).stream().map(this::gv).toList(); }
  @PostMapping("/emergency/grants") public Map<String,Object> addGrant(@PathVariable UUID wid, @RequestBody Map<String,String> b){
    access.requireRole(wid, "OWNER"); EmergencyGrant g = new EmergencyGrant(); g.workspaceId = wid; g.userId = uuid(b.get("userId"));
    if (g.userId == null || db.find(AppUser.class, g.userId).isEmpty()) throw ApiException.bad("Unknown user");
    g.reason = b.get("reason"); String e = b.get("expiresAt");
    g.expiresAt = e == null || e.isBlank() ? Instant.now().plus(Duration.ofDays(7)) : (e.length() == 10 ? LocalDate.parse(e).atStartOfDay(ZoneOffset.UTC).toInstant() : Instant.parse(e));
    g = db.save(g); access.audit(wid, "EMERGENCY_GRANT", "USER", g.userId, g.reason); return gv(g);
  }
  @DeleteMapping("/emergency/grants/{id}") public Map<String,Object> delGrant(@PathVariable UUID wid, @PathVariable UUID id){
    access.requireRole(wid, "OWNER"); EmergencyGrant g = db.find(EmergencyGrant.class, id).filter(x -> x.workspaceId.equals(wid)).orElseThrow(ApiException::notFound);
    db.remove(g); access.audit(wid, "EMERGENCY_REVOKE", "USER", g.userId, null); return m("deleted", true);
  }
}
