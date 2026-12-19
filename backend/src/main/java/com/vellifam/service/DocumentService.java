package com.vellifam.service;
import com.vellifam.domain.*;
import com.vellifam.web.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import java.time.LocalDate;
import java.util.*;
@Service
public class DocumentService {
  static final Map<String,String> EXT = Map.of("pdf","application/pdf","png","image/png","jpg","image/jpeg","jpeg","image/jpeg","webp","image/webp",
    "tiff","image/tiff","docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document","xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","csv","text/csv","txt","text/plain");
  private final Db db; private final Crypto crypto; private final AiClient ai; private final ContradictionService cs; private final Access access;
  public DocumentService(Db db, Crypto c, AiClient ai, ContradictionService cs, Access a){ this.db = db; crypto = c; this.ai = ai; this.cs = cs; access = a; }
  static boolean starts(byte[] b, int... sig){ if (b.length < sig.length) return false; for (int i = 0; i < sig.length; i++) if ((b[i] & 0xff) != sig[i]) return false; return true; }
  static void validate(String ext, byte[] b){
    if (b.length == 0) throw ApiException.bad("Empty file");
    if (b.length > 20 * 1024 * 1024) throw ApiException.bad("File exceeds 20MB");
    if (starts(b, 0x4D, 0x5A) || starts(b, 0x7F, 0x45, 0x4C, 0x46) || starts(b, 0xCA, 0xFE, 0xBA, 0xBE) || starts(b, 0x23, 0x21)) throw ApiException.bad("Executable content rejected");
    boolean ok = switch (ext) {
      case "pdf" -> starts(b, 0x25, 0x50, 0x44, 0x46);
      case "png" -> starts(b, 0x89, 0x50, 0x4E, 0x47);
      case "jpg", "jpeg" -> starts(b, 0xFF, 0xD8, 0xFF);
      case "webp" -> starts(b, 0x52, 0x49, 0x46, 0x46) && b.length > 12 && b[8] == 'W' && b[9] == 'E';
      case "tiff" -> starts(b, 0x49, 0x49, 0x2A, 0x00) || starts(b, 0x4D, 0x4D, 0x00, 0x2A);
      case "docx", "xlsx" -> starts(b, 0x50, 0x4B, 0x03, 0x04);
      case "csv", "txt" -> { int n = Math.min(b.length, 4096); boolean bin = false; for (int i = 0; i < n; i++) if (b[i] == 0) bin = true; yield !bin; }
      default -> false;
    };
    if (!ok) throw ApiException.bad("File content does not match its extension");
  }
  @SuppressWarnings("unchecked")
  @Transactional
  public Doc upload(UUID wid, MultipartFile file, UUID personId, String folder, UUID replaces) throws Exception {
    String name = Optional.ofNullable(file.getOriginalFilename()).orElse("document").replaceAll("[\\\\/]", "_");
    String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase() : "";
    if (!EXT.containsKey(ext)) throw ApiException.bad("Unsupported file type ." + ext);
    byte[] bytes = file.getBytes(); validate(ext, bytes);
    if (personId != null && db.find(Person.class, personId).filter(p -> p.workspaceId.equals(wid)).isEmpty()) throw ApiException.bad("Unknown person");
    Doc d = new Doc(); d.workspaceId = wid; d.name = name; d.mimeType = EXT.get(ext); d.size = bytes.length; d.personId = personId; d.folder = folder;
    d.sha256 = Crypto.hex(Crypto.sha256(bytes)); d.uploadedBy = access.uid(); d.category = "OTHER"; d.status = "PROCESSING";
    if (replaces != null) {
      Doc prev = db.find(Doc.class, replaces).filter(p -> p.workspaceId.equals(wid)).orElseThrow(ApiException::notFound);
      d.parentDocumentId = prev.id; d.version = prev.version + 1; if (d.personId == null) d.personId = prev.personId; if (d.folder == null) d.folder = prev.folder;
    }
    DocBlob blob = new DocBlob(); blob.id = d.id; blob.data = crypto.encrypt(bytes); db.save(blob);
    List<DocField> fields = new ArrayList<>();
    try {
      Map<String,Object> r = ai.process(bytes, name);
      d.category = String.valueOf(r.getOrDefault("category", "OTHER"));
      d.categoryConfidence = num(r.get("categoryConfidence"));
      d.method = (String) r.get("method");
      List<Map<String,Object>> pages = (List<Map<String,Object>>) r.getOrDefault("pages", List.of());
      for (var p : pages) { DocPage pg = new DocPage(); pg.documentId = d.id; pg.workspaceId = wid; pg.pageNo = (int) num(p.get("page")); pg.text = String.valueOf(p.getOrDefault("text", "")); db.save(pg); }
      d.pageCount = pages.size();
      for (var f : (List<Map<String,Object>>) r.getOrDefault("fields", List.of())) {
        DocField df = new DocField(); df.documentId = d.id; df.workspaceId = wid; df.fkey = String.valueOf(f.get("key")); df.label = String.valueOf(f.getOrDefault("label", df.fkey));
        df.fvalue = f.get("value") == null ? null : String.valueOf(f.get("value")); df.confidence = num(f.get("confidence")); df.page = (int) Math.max(1, num(f.get("page")));
        df.sourceText = f.get("sourceText") == null ? null : String.valueOf(f.get("sourceText")); fields.add(db.save(df));
      }
      d.status = "NEEDS_REVIEW"; // always needs human verification before being treated as verified
      applyDates(d, fields);
    } catch (ApiException e) { throw e; }
    catch (Exception e) { d.status = "FAILED"; }
    d = db.save(d);
    access.audit(wid, "DOCUMENT_UPLOAD", "DOCUMENT", d.id, name + " (" + d.status + ")");
    cs.recompute(wid);
    return d;
  }
  static double num(Object o){ return o instanceof Number n ? n.doubleValue() : 0; }
  public static void applyDates(Doc d, List<DocField> fields){
    for (DocField f : fields) {
      LocalDate dt = parseDate(f.fvalue);
      if (dt == null) continue;
      if (f.fkey.equals("expiry_date")) d.expiryDate = dt; else if (f.fkey.equals("issue_date")) d.issueDate = dt;
    }
  }
  public static LocalDate parseDate(String s){
    if (s == null) return null; s = s.trim();
    try { return LocalDate.parse(s); } catch (Exception ignored) {}
    for (String p : List.of("dd/MM/yyyy", "dd-MM-yyyy", "dd.MM.yyyy", "d MMM yyyy", "dd MMM yyyy")) {
      try { return LocalDate.parse(s, java.time.format.DateTimeFormatter.ofPattern(p, Locale.ENGLISH)); } catch (Exception ignored) {}
    }
    return null;
  }
}
