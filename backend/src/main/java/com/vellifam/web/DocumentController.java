package com.vellifam.web;
import com.vellifam.domain.*;
import com.vellifam.service.*;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.time.Instant;
import java.util.*;
import static com.vellifam.service.Views.m;
@RestController @RequestMapping("/api")
public class DocumentController {
  private final Db db; private final Access access; private final DocumentService ds; private final Crypto crypto; private final ContradictionService cs;
  public DocumentController(Db db, Access a, DocumentService ds, Crypto c, ContradictionService cs){ this.db = db; access = a; this.ds = ds; crypto = c; this.cs = cs; }
  Doc doc(UUID wid, UUID id){ return db.find(Doc.class, id).filter(d -> d.workspaceId.equals(wid)).orElseThrow(ApiException::notFound); }
  @GetMapping("/workspaces/{wid}/documents") @Transactional
  public List<Map<String,Object>> list(@PathVariable UUID wid, @RequestParam(required = false) String q, @RequestParam(required = false) String category, @RequestParam(required = false) UUID personId){
    access.requireRole(wid, "VIEWER");
    String ql = q == null ? null : q.toLowerCase();
    return db.list(Doc.class, "e.workspaceId = ?1 order by e.uploadedAt desc", wid).stream()
      .filter(d -> category == null || category.isBlank() || category.equals(d.category))
      .filter(d -> personId == null || personId.equals(d.personId))
      .filter(d -> ql == null || ql.isBlank() || d.name.toLowerCase().contains(ql))
      .map(d -> Views.doc(d, db.list(DocField.class, "e.documentId = ?1", d.id))).toList();
  }
  @PostMapping(value = "/workspaces/{wid}/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public Map<String,Object> upload(@PathVariable UUID wid, @RequestParam("file") MultipartFile file, @RequestParam(required = false) String personId,
                                   @RequestParam(required = false) String folder, @RequestParam(required = false) String replacesDocumentId) throws Exception {
    access.requireRole(wid, "MEMBER");
    Doc d = ds.upload(wid, file, blank(personId) ? null : UUID.fromString(personId), blank(folder) ? null : folder, blank(replacesDocumentId) ? null : UUID.fromString(replacesDocumentId));
    return Views.doc(d, db.list(DocField.class, "e.documentId = ?1", d.id));
  }
  static boolean blank(String s){ return s == null || s.isBlank() || s.equals("null") || s.equals("undefined"); }
  @GetMapping("/workspaces/{wid}/documents/{id}") @Transactional
  public Map<String,Object> get(@PathVariable UUID wid, @PathVariable UUID id){
    access.requireRole(wid, "VIEWER"); Doc d = doc(wid, id);
    var r = Views.doc(d, db.list(DocField.class, "e.documentId = ?1", id));
    r.put("pages", db.list(DocPage.class, "e.documentId = ?1 order by e.pageNo", id).stream().map(p -> m("page", p.pageNo, "text", p.text)).toList());
    access.audit(wid, "DOCUMENT_VIEW", "DOCUMENT", id, d.name);
    return r;
  }
  @PatchMapping("/workspaces/{wid}/documents/{id}") @Transactional
  public Map<String,Object> patch(@PathVariable UUID wid, @PathVariable UUID id, @RequestBody Map<String,String> b){
    access.requireRole(wid, "MEMBER"); Doc d = doc(wid, id);
    if (b.containsKey("category")) d.category = b.get("category");
    if (b.containsKey("personId")) d.personId = blank(b.get("personId")) ? null : UUID.fromString(b.get("personId"));
    if (b.containsKey("folder")) d.folder = b.get("folder");
    if (b.containsKey("status")) d.status = b.get("status");
    db.save(d); access.audit(wid, "DOCUMENT_UPDATE", "DOCUMENT", id, b.toString()); cs.recompute(wid);
    return Views.doc(d, db.list(DocField.class, "e.documentId = ?1", id));
  }
  @PutMapping("/workspaces/{wid}/documents/{id}/fields/{fieldId}") @Transactional
  public Map<String,Object> field(@PathVariable UUID wid, @PathVariable UUID id, @PathVariable UUID fieldId, @RequestBody Map<String,Object> b){
    access.requireRole(wid, "MEMBER"); Doc d = doc(wid, id);
    DocField f = db.find(DocField.class, fieldId).filter(x -> x.documentId.equals(id)).orElseThrow(ApiException::notFound);
    String old = f.fvalue;
    if (b.containsKey("value")) { String v = b.get("value") == null ? null : String.valueOf(b.get("value")); if (!Objects.equals(v, f.fvalue)) { f.fvalue = v; f.correctedByUser = true; } }
    if (b.containsKey("verified")) f.verified = Boolean.TRUE.equals(b.get("verified"));
    if (f.verified) f.confidence = 1.0;
    db.save(f);
    List<DocField> all = db.list(DocField.class, "e.documentId = ?1", id);
    DocumentService.applyDates(d, all);
    if (!all.isEmpty() && all.stream().allMatch(x -> x.verified)) d.status = "VERIFIED";
    db.save(d);
    access.audit(wid, "FIELD_CORRECT", "DOCUMENT", id, f.fkey + ": '" + old + "' -> '" + f.fvalue + "' verified=" + f.verified);
    cs.recompute(wid);
    return Views.field(f);
  }
  @PostMapping("/workspaces/{wid}/documents/{id}/link")
  public Map<String,Object> link(@PathVariable UUID wid, @PathVariable UUID id){
    access.requireRole(wid, "VIEWER"); Doc d = doc(wid, id);
    Instant exp = Instant.now().plusSeconds(300);
    access.audit(wid, "FILE_LINK", "DOCUMENT", id, d.name);
    return m("url", "/api/files/" + crypto.sign("file|" + id + "|" + exp.getEpochSecond()), "expiresAt", exp);
  }
  @GetMapping("/files/{token}")
  public ResponseEntity<byte[]> file(@PathVariable String token){
    String p = crypto.verify(token); if (p == null) throw ApiException.notFound();
    String[] parts = p.split("\\|"); if (parts.length != 3 || !parts[0].equals("file") || Long.parseLong(parts[2]) < Instant.now().getEpochSecond()) throw new ApiException(HttpStatus.GONE, "Link expired");
    Doc d = db.find(Doc.class, UUID.fromString(parts[1])).orElseThrow(ApiException::notFound);
    DocBlob blob = db.find(DocBlob.class, d.id).orElseThrow(ApiException::notFound);
    AuditLog l = new AuditLog(); l.workspaceId = d.workspaceId; l.userName = "signed-link"; l.action = "FILE_ACCESS"; l.targetType = "DOCUMENT"; l.targetId = d.id.toString(); l.detail = d.name; db.save(l);
    return ResponseEntity.ok().contentType(MediaType.parseMediaType(d.mimeType))
      .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + d.name.replace("\"", "") + "\"")
      .header("X-Content-Type-Options", "nosniff").header("Cache-Control", "no-store").body(crypto.decrypt(blob.data));
  }
  @DeleteMapping("/workspaces/{wid}/documents/{id}") @Transactional
  public Map<String,Object> delete(@PathVariable UUID wid, @PathVariable UUID id){
    access.requireRole(wid, "ADMIN"); Doc d = doc(wid, id);
    db.deleteWhere(DocField.class, "e.documentId = ?1", id); db.deleteWhere(DocPage.class, "e.documentId = ?1", id); db.deleteWhere(DocBlob.class, "e.id = ?1", id);
    db.deleteWhere(Relation.class, "e.sourceId = ?1 or e.targetId = ?1", "doc:" + id);
    db.remove(d); access.audit(wid, "DOCUMENT_DELETE", "DOCUMENT", id, d.name); cs.recompute(wid);
    return m("deleted", true);
  }
  @GetMapping("/workspaces/{wid}/documents/{id}/compare/{otherId}") @Transactional
  public List<Map<String,Object>> compare(@PathVariable UUID wid, @PathVariable UUID id, @PathVariable UUID otherId){
    access.requireRole(wid, "VIEWER"); doc(wid, id); doc(wid, otherId);
    Map<String, DocField> a = new LinkedHashMap<>(), b = new LinkedHashMap<>();
    db.list(DocField.class, "e.documentId = ?1", id).forEach(f -> a.putIfAbsent(f.fkey, f));
    db.list(DocField.class, "e.documentId = ?1", otherId).forEach(f -> b.putIfAbsent(f.fkey, f));
    Set<String> keys = new LinkedHashSet<>(a.keySet()); keys.addAll(b.keySet());
    return keys.stream().map(k -> { var fa = a.get(k); var fb = b.get(k); String va = fa == null ? null : fa.fvalue, vb = fb == null ? null : fb.fvalue;
      return m("key", k, "label", fa != null ? fa.label : fb.label, "a", va, "b", vb, "changed", !Objects.equals(va, vb)); }).toList();
  }
  @GetMapping("/workspaces/{wid}/search") @Transactional
  public List<Map<String,Object>> search(@PathVariable UUID wid, @RequestParam String q){
    access.requireRole(wid, "VIEWER");
    String ql = q.toLowerCase().trim(); if (ql.isEmpty()) return List.of();
    Map<UUID, Doc> docs = new HashMap<>(); db.list(Doc.class, "e.workspaceId = ?1", wid).forEach(d -> docs.put(d.id, d));
    List<Map<String,Object>> r = new ArrayList<>(); Set<UUID> hit = new HashSet<>();
    for (DocPage p : db.list(DocPage.class, "e.workspaceId = ?1 and lower(e.text) like ?2", wid, "%" + ql + "%")) {
      Doc d = docs.get(p.documentId); if (d == null) continue;
      int i = p.text.toLowerCase().indexOf(ql); String snip = p.text.substring(Math.max(0, i - 80), Math.min(p.text.length(), i + ql.length() + 80)).replaceAll("\\s+", " ");
      r.add(m("documentId", d.id, "documentName", d.name, "page", p.pageNo, "snippet", snip, "category", d.category)); hit.add(d.id);
    }
    for (Doc d : docs.values()) if (!hit.contains(d.id) && d.name.toLowerCase().contains(ql)) r.add(m("documentId", d.id, "documentName", d.name, "page", 1, "snippet", d.name, "category", d.category));
    return r.stream().limit(50).toList();
  }
}
