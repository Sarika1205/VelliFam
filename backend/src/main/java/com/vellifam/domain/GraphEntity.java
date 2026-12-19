package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_entity")
public class GraphEntity extends Base {
public UUID workspaceId; public String type; public String name; public UUID ownerPersonId; @Column(length=4000) public String details;
}
