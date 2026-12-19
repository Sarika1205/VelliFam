package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_membership")
public class Membership extends Base {
public UUID workspaceId; public UUID userId; public String role; public boolean consentGiven = true;
}
