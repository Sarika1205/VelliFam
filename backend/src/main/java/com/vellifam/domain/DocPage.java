package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_page")
public class DocPage extends Base {
public UUID documentId; public UUID workspaceId; public int pageNo; @Column(length=1000000) public String text;
}
