package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_user")
public class AppUser extends Base {
public String name; @Column(unique=true) public String email; public String passwordHash; public Instant createdAt = Instant.now();
}
