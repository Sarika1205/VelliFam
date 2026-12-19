package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_person")
public class Person extends Base {
public UUID workspaceId; public String name; public String relation; public LocalDate dateOfBirth;
}
