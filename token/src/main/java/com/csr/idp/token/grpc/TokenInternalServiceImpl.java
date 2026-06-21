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

    private final ValueCommands<String, String> valueCommands;

    @Inject
    public TokenInternalServiceImpl(RedisDataSource redisDataSource) {
        this.valueCommands = redisDataSource.value(String.class);
    }

    @Override
    public void issueInternalTokens(TokenIssuanceRequest request, StreamObserver<TokenIssuanceResponse> responseObserver) {
        try {
            String userId = request.getUserId();
            String clientId = request.getClientId();

            // 1. Check if the user session is invalidated in Redis
            String revocationReason = valueCommands.get("revoked:user:" + userId);
            if (revocationReason != null) {
                responseObserver.onError(Status.PERMISSION_DENIED
                        .withDescription("Token issuance blocked. User session has been invalidated: " + revocationReason)
                        .asRuntimeException());
                return;
            }

            // 2. Generate new tokens (Access Token 15 mins = 900s, Refresh Token 30 days = 2592000s)
            long accessTokenLifespan = 900; 
            long refreshTokenLifespan = 2592000;

            String accessToken = cryptoAgilityCore.issueAccessToken(userId, clientId, request.getScopesList(), accessTokenLifespan);
            String refreshToken = cryptoAgilityCore.issueRefreshToken(userId, clientId, request.getScopesList(), refreshTokenLifespan);

            TokenIssuanceResponse response = TokenIssuanceResponse.newBuilder()
                    .setAccessToken(accessToken)
                    .setRefreshToken(refreshToken)
                    .setExpiresIn(accessTokenLifespan)
                    .build();

            responseObserver.onNext(response);
            responseObserver.onCompleted();
        } catch (Exception e) {
            responseObserver.onError(Status.INTERNAL
                    .withDescription("Failed to issue tokens: " + e.getMessage())
                    .withCause(e)
                    .asRuntimeException());
        }
    }

    @Override
    public void invalidateUserSessions(SessionInvalidateRequest request, StreamObserver<SessionInvalidateResponse> responseObserver) {
        try {
            String userId = request.getUserId();
            String reasonCode = request.getReasonCode();

            // Store invalidation marker in Redis (TTL of 30 days matches the refresh token max age)
            String key = "revoked:user:" + userId;
            valueCommands.setex(key, 2592000, reasonCode);

            SessionInvalidateResponse response = SessionInvalidateResponse.newBuilder()
                    .setSuccess(true)
                    .setRevokedTokenCount(1) // Assuming single main session revoked, count can be adjusted
                    .build();

            responseObserver.onNext(response);
            responseObserver.onCompleted();
        } catch (Exception e) {
            responseObserver.onError(Status.INTERNAL
                    .withDescription("Failed to invalidate session: " + e.getMessage())
                    .withCause(e)
                    .asRuntimeException());
        }
    }
}
