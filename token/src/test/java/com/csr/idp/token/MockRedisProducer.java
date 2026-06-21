package com.csr.idp.token;

import io.quarkus.redis.datasource.RedisDataSource;
import io.quarkus.redis.datasource.value.ValueCommands;
import jakarta.annotation.Priority;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Alternative;
import jakarta.enterprise.inject.Produces;
import jakarta.inject.Singleton;
import org.mockito.Mockito;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;

@ApplicationScoped
public class MockRedisProducer {

    private final Map<String, String> mockStore = new ConcurrentHashMap<>();

    @Produces
    @Singleton
    @Alternative
    @Priority(1)
    public RedisDataSource mockRedisDataSource() {
        RedisDataSource mockDS = mock(RedisDataSource.class);
        @SuppressWarnings("unchecked")
        ValueCommands<String, String> mockCommands = mock(ValueCommands.class);

        doAnswer(invocation -> {
            String key = invocation.getArgument(0);
            return mockStore.get(key);
        }).when(mockCommands).get(anyString());

        doAnswer(invocation -> {
            String key = invocation.getArgument(0);
            String value = invocation.getArgument(1);
            mockStore.put(key, value);
            return null;
        }).when(mockCommands).set(anyString(), anyString());

        doAnswer(invocation -> {
            String key = invocation.getArgument(0);
            String value = invocation.getArgument(2);
            mockStore.put(key, value);
            return null;
        }).when(mockCommands).setex(anyString(), anyLong(), anyString());

        Mockito.when(mockDS.value(String.class)).thenReturn(mockCommands);
        return mockDS;
    }
}
