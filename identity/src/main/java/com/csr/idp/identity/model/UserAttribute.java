package com.csr.idp.identity.model;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "user_attributes", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"user_id", "attr_key"})
})
public class UserAttribute extends PanacheEntityBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    @Column(name = "user_id", nullable = false)
    public UUID userId;

    @Column(name = "attr_key", nullable = false)
    public String attrKey;

    @Column(name = "attr_value", nullable = false)
    public String attrValue;

    public static List<UserAttribute> findByUserId(UUID userId) {
        return list("userId", userId);
    }

    public static UserAttribute findByKey(UUID userId, String key) {
        return find("userId = ?1 and attrKey = ?2", userId, key).firstResult();
    }
}
