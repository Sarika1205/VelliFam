package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_contradiction")
public class Contradiction extends Base {
public UUID workspaceId; @Column(length=1000) public String ckey; public String type; public String severity; @Column(length=4000) public String explanation; public UUID personId; @Column(length=8000) public String aJson; @Column(length=8000) public String bJson; public String status = "OPEN"; @Column(length=4000) public String resolutionNote; public boolean active = true;
}
