package com.vellifam.domain;
import jakarta.persistence.*;
import java.util.UUID;
@MappedSuperclass
public abstract class Base { @Id public UUID id = UUID.randomUUID(); }
