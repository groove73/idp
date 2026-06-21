package com.csr.idp.identity.model;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "user_roles", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"user_id", "role_name"})
})
public class UserRole extends PanacheEntityBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    @Column(name = "user_id", nullable = false)
    public UUID userId;

    @Column(name = "role_name", nullable = false)
    public String roleName;

    public static List<UserRole> findByUserId(UUID userId) {
        return list("userId", userId);
    }
}
