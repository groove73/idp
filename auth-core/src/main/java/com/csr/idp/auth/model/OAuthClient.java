package com.csr.idp.auth.model;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "oauth_clients")
public class OAuthClient extends PanacheEntityBase {

    @Id
    @Column(name = "client_id")
    public String clientId;

    @Column(name = "client_secret_hash", nullable = false)
    public String clientSecretHash;

    @Column(name = "client_name", nullable = false)
    public String clientName;

    @Column(name = "redirect_uris", columnDefinition = "text[]")
    public String[] redirectUris;

    @Column(name = "allowed_scopes", columnDefinition = "text[]")
    public String[] allowedScopes;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    @Column(name = "token_settings", columnDefinition = "jsonb")
    public String tokenSettings;

    @Column(name = "created_at")
    public OffsetDateTime createdAt;

    public static OAuthClient findById(String clientId) {
        return find("clientId", clientId).firstResult();
    }
}
