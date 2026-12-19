package com.vellifam.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vellifam.domain.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.util.*;
import static com.vellifam.service.Views.m;
@Service
public class ContradictionService {
  private final Db db; private final ObjectMapper om = new ObjectMapper();
  public ContradictionService(Db db){ this.db = db; }
  static String norm(String s){ return s == null ? "" : s.toLowerCase().replaceAll("[^a-z0-9 ]", " ").replaceAll("\\s+", " ").trim(); }
  static double tokenSim(String a, String b){
    Set<String> x = new HashSet<>(Arrays.asList(norm(a).split(" "))), y = new HashSet<>(Arrays.asList(norm(b).split(" ")));
    Set<String> i = new HashSet<>(x); i.retainAll(y); Set<String> u = new HashSet<>(x); u.addAll(y);
    return u.isEmpty() ? 1 : (double) i.size() / u.size();
  }
  @Transactional
  public void recompute(UUID wid){
    List<Doc> docs = db.list(Doc.class, "e.workspaceId = ?1", wid);
    Map<UUID, Doc> byId = new HashMap<>(); docs.forEach(d -> byId.put(d.id, d));
    // only latest versions: exclude docs that are parents of another doc
    Set<UUID> superseded = new HashSet<>(); docs.forEach(d -> { if (d.parentDocumentId != null) superseded.add(d.parentDocumentId); });
    List<DocField> fields = db.list(DocField.class, "e.workspaceId = ?1", wid);
    Map<String, Map<String,Object>> found = new LinkedHashMap<>();
    Map<String, String[]> fieldTypes = Map.of("name", new String[]{"NAME_MISMATCH","MEDIUM"}, "date_of_birth", new String[]{"DOB_MISMATCH","HIGH"},
      "address", new String[]{"ADDRESS_MISMATCH","LOW"}, "nominee", new String[]{"NOMINEE_MISMATCH","MEDIUM"});
    Map<String, List<DocField>> groups = new HashMap<>();
    for (DocField f : fields) {
      Doc d = byId.get(f.documentId); if (d == null || superseded.contains(d.id) || !fieldTypes.containsKey(f.fkey) || f.fvalue == null || f.fvalue.isBlank()) continue;
      groups.computeIfAbsent((d.personId == null ? "none" : d.personId) + "|" + f.fkey, k -> new ArrayList<>()).add(f);
    }
    for (var g : groups.entrySet()) {
      if (g.getKey().startsWith("none|")) continue;
      List<DocField> l = g.getValue();
      for (int i = 0; i < l.size(); i++) for (int j = i + 1; j < l.size(); j++) {
        DocField a = l.get(i), b = l.get(j); if (a.documentId.equals(b.documentId)) continue;
        boolean differ = a.fkey.equals("name") ? tokenSim(a.fvalue, b.fvalue) < 0.75 : !norm(a.fvalue).equals(norm(b.fvalue));
        if (!differ) continue;
        String[] t = fieldTypes.get(a.fkey);
        String ka = a.documentId.toString(), kb = b.documentId.toString();
        String key = t[0] + "|" + (ka.compareTo(kb) < 0 ? ka + "|" + kb : kb + "|" + ka);
        Doc da = byId.get(a.documentId), dbb = byId.get(b.documentId);
        found.put(key, m("type", t[0], "severity", t[1], "personId", da.personId,
          "explanation", a.label + " differs between \"" + da.name + "\" (" + a.fvalue + ") and \"" + dbb.name + "\" (" + b.fvalue + "). Review which is correct; no values were changed automatically.",
          "a", side(da, a), "b", side(dbb, b)));
      }
    }
    for (Doc d : docs) {
      if (superseded.contains(d.id)) continue;
      if (d.expiryDate != null && d.expiryDate.isBefore(LocalDate.now()))
        found.put("EXPIRED|" + d.id, m("type", "EXPIRED", "severity", "HIGH", "personId", d.personId, "explanation", "\"" + d.name + "\" expired on " + d.expiryDate + ".",
          "a", m("documentId", d.id, "documentName", d.name, "page", 1, "field", "expiry_date", "value", String.valueOf(d.expiryDate)), "b", null));
    }
    Map<String, List<Doc>> byHash = new HashMap<>();
    docs.forEach(d -> { if (d.sha256 != null) byHash.computeIfAbsent(d.sha256, k -> new ArrayList<>()).add(d); });
    for (var l : byHash.values()) for (int i = 1; i < l.size(); i++) {
      Doc a = l.get(0), b = l.get(i);
      found.put("DUPLICATE|" + a.id + "|" + b.id, m("type", "DUPLICATE", "severity", "LOW", "personId", a.personId, "explanation", "\"" + b.name + "\" is an identical copy of \"" + a.name + "\".",
        "a", m("documentId", a.id, "documentName", a.name, "page", 1, "field", "file", "value", "sha256"), "b", m("documentId", b.id, "documentName", b.name, "page", 1, "field", "file", "value", "sha256")));
    }
    Map<String, Contradiction> existing = new HashMap<>();
    db.list(Contradiction.class, "e.workspaceId = ?1", wid).forEach(c -> existing.put(c.ckey, c));
    for (var c : existing.values()) if (!found.containsKey(c.ckey)) { c.active = false; db.save(c); }
    for (var e : found.entrySet()) {
      Contradiction c = existing.getOrDefault(e.getKey(), new Contradiction());
      var v = e.getValue(); c.workspaceId = wid; c.ckey = e.getKey(); c.type = (String) v.get("type"); c.severity = (String) v.get("severity");
      c.explanation = (String) v.get("explanation"); c.personId = (UUID) v.get("personId"); c.active = true;
      try { c.aJson = om.writeValueAsString(v.get("a")); c.bJson = v.get("b") == null ? null : om.writeValueAsString(v.get("b")); } catch (Exception ex) { throw new RuntimeException(ex); }
      db.save(c);
    }
  }
  private Map<String,Object> side(Doc d, DocField f){ return m("documentId", d.id, "documentName", d.name, "page", f.page, "field", f.fkey, "value", f.fvalue); }
  public Map<String,Object> view(Contradiction c){
    try { return m("id", c.id, "type", c.type, "severity", c.severity, "explanation", c.explanation, "personId", c.personId,
      "a", om.readValue(c.aJson, Map.class), "b", c.bJson == null ? null : om.readValue(c.bJson, Map.class), "status", c.status, "resolutionNote", c.resolutionNote);
    } catch (Exception e) { throw new RuntimeException(e); }
  }
}
