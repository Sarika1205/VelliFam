package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_grant")
public class EmergencyGrant extends Base {
public UUID workspaceId; public UUID userId; @Column(length=2000) public String reason; public Instant expiresAt; public Instant createdAt = Instant.now();
}
