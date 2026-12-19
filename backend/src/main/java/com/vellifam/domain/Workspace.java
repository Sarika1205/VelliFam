package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_workspace")
public class Workspace extends Base {
public String name; public String type; @Column(length=1000000) public String emergencyJson; public Instant createdAt = Instant.now();
}
