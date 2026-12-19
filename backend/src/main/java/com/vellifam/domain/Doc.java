package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_document")
public class Doc extends Base {
public UUID workspaceId; public String name; public String mimeType; public long size; public String category; public double categoryConfidence; public String status; public UUID personId; public String folder; public int version = 1; public UUID parentDocumentId; public Instant uploadedAt = Instant.now(); public int pageCount; public LocalDate expiryDate; public LocalDate issueDate; public String sha256; public UUID uploadedBy; public String method;
}
