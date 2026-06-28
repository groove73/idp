package com.csr.idp.auth.client;

import com.csr.idp.protobuf.v1.TokenInternalServiceGrpc;
import com.csr.idp.protobuf.v1.TokenIssuanceRequest;
import com.csr.idp.protobuf.v1.TokenIssuanceResponse;
import io.quarkus.grpc.GrpcClient;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.List;

@ApplicationScoped
public class TokenServiceClient {

    @GrpcClient("token")
    TokenInternalServiceGrpc.TokenInternalServiceBlockingStub tokenService;

    public TokenIssuanceResponse issueTokens(String userId, String clientId, List<String> scopes, List<String> audiences) {
        TokenIssuanceRequest.Builder requestBuilder = TokenIssuanceRequest.newBuilder()
                .setClientId(clientId)
                .addAllScopes(scopes);
        
        if (audiences != null && !audiences.isEmpty()) {
            requestBuilder.addAllAudiences(audiences);
        }
        
        if (userId != null) {
            requestBuilder.setUserId(userId);
        } else {
            requestBuilder.setUserId(""); // protobuf string fields cannot be null, they default to empty string
        }

        TokenIssuanceRequest request = requestBuilder.build();
        return tokenService.issueInternalTokens(request);
    }
}
