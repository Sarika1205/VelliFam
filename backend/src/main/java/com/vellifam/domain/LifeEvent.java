package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_life_event")
public class LifeEvent extends Base {
public UUID workspaceId; public String type; public UUID personId; public LocalDate date; @Column(length=4000) public String notes; @Column(length=1000000) public String resultJson; public Instant createdAt = Instant.now();
}
