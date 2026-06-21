#!/bin/bash

# CSR IdP Token Service Endpoint Test Script
# This script helps verify the REST and gRPC endpoints of the Token Service.

echo "========================================================="
echo " CSR Next-Gen IdP: Token Service Endpoint Integration Test"
echo "========================================================="
echo ""

# 1. Test REST JWKS Endpoint
echo "[1/3] Fetching JWKS REST Endpoint..."
HTTP_PORT=8084
JWKS_URL="http://localhost:${HTTP_PORT}/.well-known/jwks.json"

echo "Sending GET request to ${JWKS_URL}..."
JWKS_RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" ${JWKS_URL})
HTTP_STATUS=$(echo "$JWKS_RESPONSE" | grep "HTTP_STATUS" | cut -d':' -f2)
BODY=$(echo "$JWKS_RESPONSE" | grep -v "HTTP_STATUS")

if [ "$HTTP_STATUS" -eq 200 ]; then
  echo "✅ JWKS REST Endpoint Success (HTTP 200)"
  echo "Response Payload:"
  echo "$BODY" | jq . 2>/dev/null || echo "$BODY"
else
  echo "❌ JWKS REST Endpoint Failed (HTTP ${HTTP_STATUS})"
  echo "Is the service running on port ${HTTP_PORT}? Try running: ./gradlew :token:quarkusDev"
fi

echo ""
echo "========================================================="
echo ""

# 2. Test gRPC - IssueInternalTokens
echo "[2/3] Calling gRPC IssueInternalTokens via grpcurl..."
GRPC_PORT=8084
PROTO_PATH="../proto/src/main/proto/internal_services.proto"

if ! command -v grpcurl &> /dev/null; then
  echo "⚠️ 'grpcurl' tool is not installed. Here is the command template to run after installing it:"
  echo "grpcurl -plaintext -import-path ../proto/src/main/proto -proto internal_services.proto \\"
  echo "  -d '{\"user_id\": \"test-user-uuid\", \"client_id\": \"test-client-id\", \"scopes\": [\"openid\", \"profile\"]}' \\"
  echo "  localhost:${GRPC_PORT} idp.architecture.v1.TokenInternalService/IssueInternalTokens"
else
  echo "Sending gRPC Request to localhost:${GRPC_PORT}..."
  grpcurl -plaintext -import-path ../proto/src/main/proto -proto internal_services.proto \
    -d '{"user_id": "test-user-uuid", "client_id": "test-client-id", "scopes": ["openid", "profile"]}' \
    localhost:${GRPC_PORT} idp.architecture.v1.TokenInternalService/IssueInternalTokens
fi

echo ""
echo "========================================================="
echo ""

# 3. Test gRPC - InvalidateUserSessions
echo "[3/3] Calling gRPC InvalidateUserSessions via grpcurl..."

if ! command -v grpcurl &> /dev/null; then
  echo "⚠️ 'grpcurl' tool is not installed. Here is the command template to run after installing it:"
  echo "grpcurl -plaintext -import-path ../proto/src/main/proto -proto internal_services.proto \\"
  echo "  -d '{\"user_id\": \"test-user-uuid\", \"reason_code\": \"FORCE_LOGOUT\"}' \\"
  echo "  localhost:${GRPC_PORT} idp.architecture.v1.TokenInternalService/InvalidateUserSessions"
else
  echo "Sending gRPC Request to localhost:${GRPC_PORT}..."
  grpcurl -plaintext -import-path ../proto/src/main/proto -proto internal_services.proto \
    -d '{"user_id": "test-user-uuid", "reason_code": "FORCE_LOGOUT"}' \
    localhost:${GRPC_PORT} idp.architecture.v1.TokenInternalService/InvalidateUserSessions
fi

echo ""
echo "========================================================="
echo "Testing script completed."
