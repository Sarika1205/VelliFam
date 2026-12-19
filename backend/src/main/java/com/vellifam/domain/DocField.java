package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_field")
public class DocField extends Base {
public UUID documentId; public UUID workspaceId; public String fkey; public String label; @Column(length=4000) public String fvalue; public double confidence; public int page; @Column(length=4000) public String sourceText; public boolean verified; public boolean correctedByUser;
}
