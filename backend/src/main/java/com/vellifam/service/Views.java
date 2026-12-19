package com.vellifam.service;
import com.vellifam.domain.*;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;
public final class Views {
  private Views(){}
  public static Map<String,Object> m(Object... kv){ Map<String,Object> r = new LinkedHashMap<>(); for (int i = 0; i < kv.length; i += 2) r.put((String) kv[i], kv[i+1]); return r; }
  public static Map<String,Object> doc(Doc d, List<DocField> fields){
    Map<String,Object> r = m("id", d.id, "name", d.name, "mimeType", d.mimeType, "size", d.size, "category", d.category, "categoryConfidence", d.categoryConfidence,
      "status", d.status, "personId", d.personId, "folder", d.folder, "version", d.version, "parentDocumentId", d.parentDocumentId, "uploadedAt", d.uploadedAt,
      "pageCount", d.pageCount, "expiryDate", d.expiryDate, "issueDate", d.issueDate);
    if (fields != null) r.put("fields", fields.stream().map(Views::field).toList());
    return r;
  }
  public static Map<String,Object> field(DocField f){
    return m("id", f.id, "key", f.fkey, "label", f.label, "value", f.fvalue, "confidence", f.confidence, "page", f.page, "sourceText", f.sourceText, "verified", f.verified, "correctedByUser", f.correctedByUser);
  }
  public static Map<String,Object> task(TaskItem t, String assigneeName){
    return m("id", t.id, "title", t.title, "description", t.description, "dueDate", t.dueDate, "status", t.status, "assigneeUserId", t.assigneeUserId, "assigneeName", assigneeName,
      "documentId", t.documentId, "lifeEventId", t.lifeEventId, "priority", t.priority, "completedAt", t.completedAt);
  }
  public static Map<String,Object> person(Person p){ return m("id", p.id, "name", p.name, "relation", p.relation, "dateOfBirth", p.dateOfBirth); }
  public static String level(long days){ return days < 0 ? "OVERDUE" : days <= 30 ? "URGENT" : days <= 90 ? "WARNING" : "INFO"; }
  public static Map<String,Object> reminder(UUID docId, String name, String kind, LocalDate due){
    long days = ChronoUnit.DAYS.between(LocalDate.now(), due);
    return m("documentId", docId, "documentName", name, "kind", kind, "dueDate", due, "daysLeft", days, "level", level(days));
  }
}
