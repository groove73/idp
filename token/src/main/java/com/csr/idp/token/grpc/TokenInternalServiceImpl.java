package com.csr.idp.token.grpc;

import com.csr.idp.protobuf.v1.*;
import com.csr.idp.token.crypto.CryptoAgilityCore;
import io.grpc.Status;
import io.grpc.stub.StreamObserver;
import io.quarkus.grpc.GrpcService;
import io.quarkus.redis.datasource.RedisDataSource;
import io.quarkus.redis.datasource.value.ValueCommands;
import jakarta.inject.Inject;

@GrpcService
public class TokenInternalServiceImpl extends TokenInternalServiceGrpc.TokenInternalServiceImplBase {

    @Inject
    CryptoAgilityCore cryptoAgilityCore;

    @Inject
    io.vertx.core.Vertx vertx;

    private final ValueCommands<String, String> valueCommands;

    @Inject
    public TokenInternalServiceImpl(RedisDataSource redisDataSource) {
        this.valueCommands = redisDataSource.value(String.class);
    }

    @Override
    public void issueInternalTokens(TokenIssuanceRequest request, StreamObserver<TokenIssuanceResponse> responseObserver) {
        // Explicitly offload blocking operations (Redis, Crypto) to Vert.x worker thread pool
        vertx.executeBlocking(promise -> {
            try {
                String userId = request.getUserId();
                String clientId = request.getClientId();

                // 1. Check if the user session is invalidated in Redis (blocking Redis call)
                String revocationReason = valueCommands.get("revoked:user:" + userId);
                if (revocationReason != null) {
                    promise.fail(Status.PERMISSION_DENIED
                            .withDescription("Token issuance blocked. User session has been invalidated: " + revocationReason)
                            .asRuntimeException());
                    return;
                }

                // 2. Generate new tokens (Access Token 15 mins = 900s, Refresh Token 30 days = 2592000s)
                long accessTokenLifespan = 900; 
                long refreshTokenLifespan = 2592000;
                java.util.List<String> audiences = request.getAudiencesList();

                String accessToken = cryptoAgilityCore.issueAccessToken(userId, clientId, request.getScopesList(), audiences, accessTokenLifespan);
                String refreshToken = cryptoAgilityCore.issueRefreshToken(userId, clientId, request.getScopesList(), audiences, refreshTokenLifespan);

                TokenIssuanceResponse response = TokenIssuanceResponse.newBuilder()
                        .setAccessToken(accessToken)
                        .setRefreshToken(refreshToken)
                        .setExpiresIn(accessTokenLifespan)
                        .build();

                promise.complete(response);
            } catch (Exception e) {
                promise.fail(e);
            }
        }, false, res -> {
            if (res.succeeded()) {
                responseObserver.onNext((TokenIssuanceResponse) res.result());
                responseObserver.onCompleted();
            } else {
                Throwable cause = res.cause();
                if (cause instanceof io.grpc.StatusRuntimeException) {
                    responseObserver.onError(cause);
                } else {
                    responseObserver.onError(Status.INTERNAL
                            .withDescription("Failed to issue tokens: " + cause.getMessage())
                            .withCause(cause)
                            .asRuntimeException());
                }
            }
        });
    }

    @Override
    public void invalidateUserSessions(SessionInvalidateRequest request, StreamObserver<SessionInvalidateResponse> responseObserver) {
        // Explicitly offload blocking operations (Redis) to Vert.x worker thread pool
        vertx.executeBlocking(promise -> {
            try {
                String userId = request.getUserId();
                String reasonCode = request.getReasonCode();

                // Store invalidation marker in Redis (blocking Redis call)
                String key = "revoked:user:" + userId;
                valueCommands.setex(key, 2592000, reasonCode);

                SessionInvalidateResponse response = SessionInvalidateResponse.newBuilder()
                        .setSuccess(true)
                        .setRevokedTokenCount(1)
                        .build();

                promise.complete(response);
            } catch (Exception e) {
                promise.fail(e);
            }
        }, false, res -> {
            if (res.succeeded()) {
                responseObserver.onNext((SessionInvalidateResponse) res.result());
                responseObserver.onCompleted();
            } else {
                responseObserver.onError(Status.INTERNAL
                        .withDescription("Failed to invalidate session: " + res.cause().getMessage())
                        .withCause(res.cause())
                        .asRuntimeException());
            }
        });
    }
}
