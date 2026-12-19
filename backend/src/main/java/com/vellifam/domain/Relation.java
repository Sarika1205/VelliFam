package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_relation")
public class Relation extends Base {
public UUID workspaceId; public String sourceId; public String targetId; public String label;
}
