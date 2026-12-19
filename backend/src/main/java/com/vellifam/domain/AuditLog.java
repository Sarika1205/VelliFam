package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_audit")
public class AuditLog extends Base {
public UUID workspaceId; public UUID userId; public String userName; public Instant at = Instant.now(); public String action; public String targetType; public String targetId; @Column(length=4000) public String detail; public String ip;
}
