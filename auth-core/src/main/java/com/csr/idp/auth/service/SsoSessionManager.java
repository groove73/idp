package com.csr.idp.auth.service;

import io.quarkus.redis.datasource.RedisDataSource;
import io.quarkus.redis.datasource.value.ValueCommands;
import io.quarkus.redis.datasource.value.SetArgs;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.UUID;

@ApplicationScoped
public class SsoSessionManager {

    private final ValueCommands<String, String> valueCommands;
    private static final long SESSION_TTL = 86400; // 24 hours

    @Inject
    public SsoSessionManager(RedisDataSource redisDataSource) {
        this.valueCommands = redisDataSource.value(String.class);
    }

    public String createSession(String userId) {
        String sessionId = UUID.randomUUID().toString();
        valueCommands.set("sso_session:" + sessionId, userId, new SetArgs().ex(SESSION_TTL));
        return sessionId;
    }

    public String getUserIdFromSession(String sessionId) {
        if (sessionId == null) return null;
        return valueCommands.get("sso_session:" + sessionId);
    }

    public void invalidateSession(String sessionId) {
        if (sessionId != null) {
            valueCommands.getdel("sso_session:" + sessionId);
        }
    }
}
