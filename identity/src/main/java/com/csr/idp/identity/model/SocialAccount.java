package com.csr.idp.identity.model;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "social_accounts", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"provider", "provider_user_id"})
})
public class SocialAccount extends PanacheEntityBase {

    @Id
    @GeneratedValue
    @Column(name = "id")
    public UUID id;

    @Column(name = "user_id", nullable = false)
    public UUID userId;

    @Column(nullable = false)
    public String provider; // e.g., 'google', 'apple'

    @Column(name = "provider_user_id", nullable = false)
    public String providerUserId;

    @Column(name = "created_at")
    public OffsetDateTime createdAt = OffsetDateTime.now();

    public static List<SocialAccount> findByUserId(UUID userId) {
        return list("userId", userId);
    }

    public static SocialAccount findByProvider(String provider, String providerUserId) {
        return find("provider = ?1 and providerUserId = ?2", provider, providerUserId).firstResult();
    }
}
