package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_task")
public class TaskItem extends Base {
public UUID workspaceId; public String title; @Column(length=4000) public String description; public LocalDate dueDate; public String status = "OPEN"; public UUID assigneeUserId; public UUID documentId; public UUID lifeEventId; public String priority = "MEDIUM"; public Instant completedAt;
}
