package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_notification")
public class Notification extends Base {
public UUID workspaceId; public UUID documentId; @Column(length=2000) public String message; public String level; @Column(unique=true) public String dedupeKey; public Instant createdAt = Instant.now();
}
