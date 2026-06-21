package com.csr.idp.token;

import com.csr.idp.protobuf.v1.*;
import com.csr.idp.token.grpc.TokenInternalServiceImpl;
import io.grpc.stub.StreamObserver;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

@QuarkusTest
public class TokenInternalServiceTest {

    @Inject
    @io.quarkus.grpc.GrpcService
    TokenInternalServiceImpl tokenInternalService;

    @Test
    public void testIssueAndInvalidateTokens() throws Exception {
        String userId = "grpc-user-1";
        TokenIssuanceRequest request = TokenIssuanceRequest.newBuilder()
                .setUserId(userId)
                .setClientId("client-1")
                .addAllScopes(List.of("openid", "profile"))
                .build();

        AtomicReference<TokenIssuanceResponse> responseRef = new AtomicReference<>();
        AtomicReference<Throwable> errorRef = new AtomicReference<>();
        CountDownLatch latch = new CountDownLatch(1);

        tokenInternalService.issueInternalTokens(request, new StreamObserver<TokenIssuanceResponse>() {
            @Override
            public void onNext(TokenIssuanceResponse value) {
                responseRef.set(value);
            }

            @Override
            public void onError(Throwable t) {
                errorRef.set(t);
                latch.countDown();
            }

            @Override
            public void onCompleted() {
                latch.countDown();
            }
        });

        assertTrue(latch.await(5, TimeUnit.SECONDS));
        assertNull(errorRef.get());
        assertNotNull(responseRef.get());
        assertNotNull(responseRef.get().getAccessToken());
        assertNotNull(responseRef.get().getRefreshToken());

        // Invalidate session
        SessionInvalidateRequest invalidateRequest = SessionInvalidateRequest.newBuilder()
                .setUserId(userId)
                .setReasonCode("LOGOUT")
                .build();

        AtomicReference<SessionInvalidateResponse> invalidateResponseRef = new AtomicReference<>();
        CountDownLatch latch2 = new CountDownLatch(1);

        tokenInternalService.invalidateUserSessions(invalidateRequest, new StreamObserver<SessionInvalidateResponse>() {
            @Override
            public void onNext(SessionInvalidateResponse value) {
                invalidateResponseRef.set(value);
            }

            @Override
            public void onError(Throwable t) {
                latch2.countDown();
            }

            @Override
            public void onCompleted() {
                latch2.countDown();
            }
        });

        assertTrue(latch2.await(5, TimeUnit.SECONDS));
        assertTrue(invalidateResponseRef.get().getSuccess());

        // Now issue token should fail due to revocation
        AtomicReference<Throwable> errorRef2 = new AtomicReference<>();
        CountDownLatch latch3 = new CountDownLatch(1);

        tokenInternalService.issueInternalTokens(request, new StreamObserver<TokenIssuanceResponse>() {
            @Override
            public void onNext(TokenIssuanceResponse value) {}

            @Override
            public void onError(Throwable t) {
                errorRef2.set(t);
                latch3.countDown();
            }

            @Override
            public void onCompleted() {
                latch3.countDown();
            }
        });

        assertTrue(latch3.await(5, TimeUnit.SECONDS));
        assertNotNull(errorRef2.get(), "Should fail because user session is revoked");
        assertTrue(errorRef2.get().getMessage().contains("User session has been invalidated"));
    }
}
