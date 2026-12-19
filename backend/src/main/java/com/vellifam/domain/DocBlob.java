package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.*;
@Entity @Table(name="vf_blob")
public class DocBlob extends Base {
@Column(columnDefinition="bytea") public byte[] data;
}
