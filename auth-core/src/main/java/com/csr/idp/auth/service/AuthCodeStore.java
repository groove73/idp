package com.csr.idp.auth.service;

import io.quarkus.redis.datasource.RedisDataSource;
import io.quarkus.redis.datasource.value.ValueCommands;
import io.quarkus.redis.datasource.value.SetArgs;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import io.vertx.core.json.JsonObject;
import java.util.UUID;

@ApplicationScoped
public class AuthCodeStore {

    private final ValueCommands<String, String> valueCommands;

    @Inject
    public AuthCodeStore(RedisDataSource redisDataSource) {
        this.valueCommands = redisDataSource.value(String.class);
    }

    public String generateAndSaveCode(String userId, String clientId, String redirectUri, String codeChallenge) {
        String code = UUID.randomUUID().toString();
        JsonObject payload = new JsonObject()
                .put("userId", userId)
                .put("clientId", clientId)
                .put("redirectUri", redirectUri)
                .put("codeChallenge", codeChallenge);
        
        valueCommands.set("auth_code:" + code, payload.encode(), new SetArgs().ex(60)); // 1 min TTL
        return code;
    }

    public JsonObject consumeCode(String code) {
        String key = "auth_code:" + code;
        String data = valueCommands.get(key);
        if (data != null) {
            valueCommands.getdel(key); // Consume immediately to prevent replay
            return new JsonObject(data);
        }
        return null;
    }
}
